import { Router } from 'express';
import { pool } from '../db.js';
import { SETORES, hashSenha, confereSenha, gerarToken, exige } from '../auth.js';

const r = Router();

const limparSetores = (s) => [...new Set((Array.isArray(s) ? s : []).filter((x) => SETORES.includes(x)))];

r.post('/login', async (req, res) => {
  const login = String(req.body?.login || 'admin').trim().toLowerCase();
  const senha = String(req.body?.senha || '');
  const { rows } = await pool.query('SELECT * FROM usuarios WHERE lower(login)=$1 AND ativo', [login]);
  const u = rows[0];
  if (!u || !confereSenha(senha, u.senha_hash)) return res.status(401).json({ erro: 'Usuário ou senha incorretos.' });
  res.json({ token: gerarToken(u), usuario: { id: u.id, nome: u.nome, login: u.login, setores: u.setores } });
});

r.get('/me', exige(), (req, res) => res.json(req.usuario));

r.put('/me/senha', exige(), async (req, res) => {
  const { atual, nova } = req.body || {};
  if (!nova || String(nova).length < 6) return res.status(400).json({ erro: 'A senha nova precisa ter pelo menos 6 caracteres.' });
  const { rows } = await pool.query('SELECT senha_hash FROM usuarios WHERE id=$1', [req.usuario.id]);
  if (!confereSenha(String(atual || ''), rows[0].senha_hash)) return res.status(400).json({ erro: 'Senha atual incorreta.' });
  await pool.query('UPDATE usuarios SET senha_hash=$1 WHERE id=$2', [hashSenha(String(nova)), req.usuario.id]);
  res.json({ ok: true });
});

r.get('/usuarios', exige('admin'), async (_req, res) => {
  const { rows } = await pool.query('SELECT id, nome, login, setores, ativo FROM usuarios ORDER BY ativo DESC, nome');
  res.json(rows);
});

r.post('/usuarios', exige('admin'), async (req, res) => {
  const nome = String(req.body?.nome || '').trim();
  const login = String(req.body?.login || '').trim().toLowerCase();
  const senha = String(req.body?.senha || '');
  if (!nome || !login) return res.status(400).json({ erro: 'Informe nome e login.' });
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) return res.status(400).json({ erro: 'Login: 3 a 30 letras minúsculas, números, ponto, traço ou _.' });
  if (senha.length < 6) return res.status(400).json({ erro: 'A senha precisa ter pelo menos 6 caracteres.' });
  try {
    const { rows } = await pool.query(
      'INSERT INTO usuarios (nome, login, senha_hash, setores) VALUES ($1,$2,$3,$4) RETURNING id, nome, login, setores, ativo',
      [nome, login, hashSenha(senha), limparSetores(req.body.setores)]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ erro: 'Já existe um usuário com esse login.' });
    throw e;
  }
});

r.put('/usuarios/:id', exige('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const nome = String(req.body?.nome || '').trim();
  if (!nome) return res.status(400).json({ erro: 'Informe o nome.' });
  const setores = limparSetores(req.body.setores);
  const ativo = req.body.ativo !== false;
  // Não deixa o sistema ficar sem nenhum admin ativo
  if (!setores.includes('admin') || !ativo) {
    const { rows } = await pool.query(
      `SELECT COUNT(*)::int AS n FROM usuarios WHERE ativo AND 'admin' = ANY(setores) AND id <> $1`, [id]
    );
    if (rows[0].n === 0) return res.status(400).json({ erro: 'Precisa ficar pelo menos um administrador ativo.' });
  }
  const senha = req.body.senha ? String(req.body.senha) : null;
  if (senha && senha.length < 6) return res.status(400).json({ erro: 'A senha precisa ter pelo menos 6 caracteres.' });
  const { rows } = await pool.query(
    `UPDATE usuarios SET nome=$1, setores=$2, ativo=$3, senha_hash=COALESCE($4, senha_hash)
     WHERE id=$5 RETURNING id, nome, login, setores, ativo`,
    [nome, setores, ativo, senha ? hashSenha(senha) : null, id]
  );
  if (!rows.length) return res.status(404).json({ erro: 'Usuário não encontrado.' });
  res.json(rows[0]);
});

export default r;
