// Carrega os eventos iniciais de 2027. Só insere se a tabela estiver vazia.
// Para recarregar do zero: node seed.js --forcar
import { readFileSync } from 'fs';
import { pool, criarTabelas } from './db.js';

const forcar = process.argv.includes('--forcar');
const { temas, eventos } = JSON.parse(readFileSync(new URL('./seed-data.json', import.meta.url)));

await criarTabelas();
const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM eventos');

if (rows[0].n > 0 && !forcar) {
  console.log(`Já existem ${rows[0].n} eventos. Nada foi feito (use --forcar para apagar e recarregar).`);
} else {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    if (forcar) await c.query('DELETE FROM eventos; DELETE FROM temas WHERE ano = 2027;');
    for (const e of eventos) {
      await c.query(
        'INSERT INTO eventos (data_inicio, data_fim, titulo, categoria, local) VALUES ($1,$2,$3,$4,$5)',
        [e.data_inicio, e.data_fim, e.titulo, e.categoria, e.local]
      );
    }
    for (const [mes, tema] of Object.entries(temas)) {
      await c.query(
        'INSERT INTO temas (ano, mes, tema) VALUES (2027,$1,$2) ON CONFLICT (ano, mes) DO UPDATE SET tema = EXCLUDED.tema',
        [Number(mes), tema]
      );
    }
    await c.query('COMMIT');
    console.log(`${eventos.length} eventos e ${Object.keys(temas).length} temas carregados.`);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
await pool.end();
