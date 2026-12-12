import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import path from 'path';
import { existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { pool, criarTabelas } from './db.js';
import { cargaInicial } from './carga.js';

const app = express();
const PORT = process.env.PORT || 3001;
const SECRET = process.env.JWT_SECRET || 'troque-este-segredo';
const SENHA = process.env.ADMIN_PASSWORD;

const origens = (process.env.FRONTEND_URL || '*').split(',').map((s) => s.trim());
app.use(cors({ origin: origens.includes('*') ? true : origens }));
app.use(express.json());

const CATEGORIAS = ['L', 'A', 'B', 'C'];
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function exigeAdmin(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ erro: 'Faça login para editar.' });
  }
}

function validar(b) {
  const titulo = String(b.titulo || '').trim();
  const data_inicio = String(b.data_inicio || '');
  let data_fim = b.data_fim ? String(b.data_fim) : null;
  const categoria = CATEGORIAS.includes(b.categoria) ? b.categoria : null;
  const local = b.local ? String(b.local).trim() || null : null;
  if (!titulo) return { erro: 'Informe o nome do evento.' };
  if (!DATA.test(data_inicio)) return { erro: 'Data inválida.' };
  if (data_fim && !DATA.test(data_fim)) return { erro: 'Data final inválida.' };
  if (data_fim && data_fim <= data_inicio) data_fim = null;
  if (!categoria) return { erro: 'Categoria inválida.' };
  return { titulo, data_inicio, data_fim, categoria, local };
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.post('/api/login', (req, res) => {
  if (!SENHA) return res.status(500).json({ erro: 'ADMIN_PASSWORD não configurada no servidor.' });
  if (req.body?.senha !== SENHA) return res.status(401).json({ erro: 'Senha incorreta.' });
  res.json({ token: jwt.sign({ admin: true }, SECRET, { expiresIn: '30d' }) });
});

app.get('/api/eventos', async (req, res) => {
  const ano = parseInt(req.query.ano) || 2027;
  const { rows } = await pool.query(
    `SELECT id, data_inicio, data_fim, titulo, categoria, local FROM eventos
     WHERE EXTRACT(YEAR FROM data_inicio) = $1
     ORDER BY data_inicio, COALESCE(data_fim, data_inicio) DESC, id`,
    [ano]
  );
  res.json(rows);
});

app.post('/api/eventos', exigeAdmin, async (req, res) => {
  const v = validar(req.body);
  if (v.erro) return res.status(400).json(v);
  const { rows } = await pool.query(
    `INSERT INTO eventos (data_inicio, data_fim, titulo, categoria, local)
     VALUES ($1,$2,$3,$4,$5) RETURNING id, data_inicio, data_fim, titulo, categoria, local`,
    [v.data_inicio, v.data_fim, v.titulo, v.categoria, v.local]
  );
  res.status(201).json(rows[0]);
});

app.put('/api/eventos/:id', exigeAdmin, async (req, res) => {
  const v = validar(req.body);
  if (v.erro) return res.status(400).json(v);
  const { rows } = await pool.query(
    `UPDATE eventos SET data_inicio=$1, data_fim=$2, titulo=$3, categoria=$4, local=$5, alterado_em=now()
     WHERE id=$6 RETURNING id, data_inicio, data_fim, titulo, categoria, local`,
    [v.data_inicio, v.data_fim, v.titulo, v.categoria, v.local, req.params.id]
  );
  if (!rows.length) return res.status(404).json({ erro: 'Evento não encontrado.' });
  res.json(rows[0]);
});

app.delete('/api/eventos/:id', exigeAdmin, async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM eventos WHERE id=$1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ erro: 'Evento não encontrado.' });
  res.status(204).end();
});

app.get('/api/temas', async (req, res) => {
  const ano = parseInt(req.query.ano) || 2027;
  const { rows } = await pool.query('SELECT mes, tema FROM temas WHERE ano=$1 ORDER BY mes', [ano]);
  res.json(Object.fromEntries(rows.map((r) => [r.mes, r.tema])));
});

app.put('/api/temas/:ano/:mes', exigeAdmin, async (req, res) => {
  const ano = parseInt(req.params.ano);
  const mes = parseInt(req.params.mes);
  const tema = String(req.body?.tema || '').trim();
  if (!ano || mes < 1 || mes > 12) return res.status(400).json({ erro: 'Mês inválido.' });
  if (!tema) {
    await pool.query('DELETE FROM temas WHERE ano=$1 AND mes=$2', [ano, mes]);
  } else {
    await pool.query(
      `INSERT INTO temas (ano, mes, tema) VALUES ($1,$2,$3)
       ON CONFLICT (ano, mes) DO UPDATE SET tema = EXCLUDED.tema`,
      [ano, mes, tema]
    );
  }
  res.json({ mes, tema });
});

// Frontend (build do Vite) servido pelo próprio Express — um serviço só no Railway
const DIST = fileURLToPath(new URL('../frontend/dist', import.meta.url));
if (existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ erro: 'Erro no servidor.' });
});

// Mostra o motivo real da falha (AggregateError vem com message vazia)
function descreverErro(e) {
  const partes = [e.code, e.message].filter(Boolean);
  if (e.errors?.length) partes.push(...e.errors.map((x) => `${x.code || ''} ${x.address || ''}:${x.port || ''} ${x.message || ''}`.trim()));
  return partes.join(' | ') || String(e);
}

function destinoBanco() {
  const url = process.env.DATABASE_URL;
  if (!url) return 'DATABASE_URL NÃO DEFINIDA';
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || 5432}${u.pathname}`;
  } catch {
    return 'DATABASE_URL inválida';
  }
}

async function iniciar() {
  console.log('Banco:', destinoBanco());
  for (let tentativa = 1; tentativa <= 6; tentativa++) {
    try {
      await criarTabelas();
      await cargaInicial(pool);
      app.listen(PORT, () => console.log(`API do calendário na porta ${PORT}`));
      return;
    } catch (e) {
      console.error(`Falha ao conectar no banco (tentativa ${tentativa}/6): ${descreverErro(e)}`);
      await new Promise((r) => setTimeout(r, tentativa * 2000));
    }
  }
  process.exit(1);
}

iniciar();
