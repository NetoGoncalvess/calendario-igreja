// Login individual por usuário, com setores (permissões)
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

const SECRET = process.env.JWT_SECRET || 'troque-este-segredo';

// admin       → tudo, inclusive usuários e configuração
// calendario  → criar/editar/excluir eventos e temas
// secretaria  → cadastro de crianças e responsáveis
// tesouraria  → mensalidades/AVENTURI (baixas), valores e geração de cobranças
// caixa       → entradas e saídas do caixa do clube
export const SETORES = ['admin', 'calendario', 'secretaria', 'tesouraria', 'caixa'];

export function hashSenha(senha) {
  const sal = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, sal, 64).toString('hex');
  return `${sal}:${hash}`;
}

export function confereSenha(senha, guardado) {
  const [sal, hash] = String(guardado || '').split(':');
  if (!sal || !hash) return false;
  const teste = crypto.scryptSync(senha, sal, 64);
  const original = Buffer.from(hash, 'hex');
  return original.length === teste.length && crypto.timingSafeEqual(original, teste);
}

export function gerarToken(u) {
  return jwt.sign({ id: u.id }, SECRET, { expiresIn: '30d' });
}

// Primeiro uso: se não existe nenhum usuário, cria "admin" com a ADMIN_PASSWORD
export async function garantirAdmin() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM usuarios');
  if (rows[0].n > 0) return;
  const senha = process.env.ADMIN_PASSWORD;
  if (!senha) {
    console.warn('Nenhum usuário e ADMIN_PASSWORD não definida: ninguém consegue entrar.');
    return;
  }
  await pool.query(
    `INSERT INTO usuarios (nome, login, senha_hash, setores) VALUES ('Administrador', 'admin', $1, $2)`,
    [hashSenha(senha), SETORES]
  );
  console.log('Usuário "admin" criado com a senha da variável ADMIN_PASSWORD.');
}

// Lê o usuário do token e confere no banco (usuário desativado perde o acesso na hora)
export async function lerUsuario(req, _res, next) {
  req.usuario = null;
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  if (token) {
    try {
      const { id } = jwt.verify(token, SECRET);
      const { rows } = await pool.query(
        'SELECT id, nome, login, setores FROM usuarios WHERE id=$1 AND ativo', [id]
      );
      req.usuario = rows[0] || null;
    } catch { /* token inválido: segue como visitante */ }
  }
  next();
}

export const temSetor = (u, ...setores) =>
  !!u && (u.setores.includes('admin') || setores.some((s) => u.setores.includes(s)));

// Middleware: exige um dos setores (admin sempre passa)
export function exige(...setores) {
  return (req, res, next) => {
    if (!req.usuario) return res.status(401).json({ erro: 'Faça login.' });
    if (setores.length && !temSetor(req.usuario, ...setores)) {
      return res.status(403).json({ erro: 'Seu usuário não tem acesso a esta parte.' });
    }
    next();
  };
}
