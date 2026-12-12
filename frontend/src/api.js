// Mesmo endereço do site (o Express serve o frontend e a API juntos)
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const KEY = 'cal-token';

export const getToken = () => localStorage.getItem(KEY);
export const sair = () => localStorage.removeItem(KEY);

async function req(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  const r = await fetch(BASE + path, { ...opts, headers });
  if (r.status === 401 && t) sair();
  if (r.status === 204) return null;
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.erro || `Erro ${r.status}`);
  return body;
}

export async function login(senha) {
  const { token } = await req('/api/login', { method: 'POST', body: JSON.stringify({ senha }) });
  localStorage.setItem(KEY, token);
}

export const listarEventos = (ano) => req(`/api/eventos?ano=${ano}`);
export const listarTemas = (ano) => req(`/api/temas?ano=${ano}`);
export const criarEvento = (e) => req('/api/eventos', { method: 'POST', body: JSON.stringify(e) });
export const salvarEvento = (id, e) => req(`/api/eventos/${id}`, { method: 'PUT', body: JSON.stringify(e) });
export const excluirEvento = (id) => req(`/api/eventos/${id}`, { method: 'DELETE' });
export const salvarTema = (ano, mes, tema) =>
  req(`/api/temas/${ano}/${mes}`, { method: 'PUT', body: JSON.stringify({ tema }) });
