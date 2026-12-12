// Carga inicial automática: se a tabela de eventos estiver vazia quando o
// servidor sobe, insere os eventos de seed-data.json. Depois disso não faz nada.
import { readFileSync } from 'fs';

export async function cargaInicial(pool) {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM eventos');
  if (rows[0].n > 0) return;

  const { temas, eventos } = JSON.parse(readFileSync(new URL('./seed-data.json', import.meta.url)));
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    for (const e of eventos) {
      await c.query(
        'INSERT INTO eventos (data_inicio, data_fim, titulo, categoria, local) VALUES ($1,$2,$3,$4,$5)',
        [e.data_inicio, e.data_fim, e.titulo, e.categoria, e.local]
      );
    }
    for (const [mes, tema] of Object.entries(temas)) {
      await c.query(
        'INSERT INTO temas (ano, mes, tema) VALUES (2027,$1,$2) ON CONFLICT (ano, mes) DO NOTHING',
        [Number(mes), tema]
      );
    }
    await c.query('COMMIT');
    console.log(`Carga inicial: ${eventos.length} eventos e ${Object.keys(temas).length} temas.`);
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
