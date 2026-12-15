// Mesmo endereço do site (o Express serve o frontend e a API juntos)
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const KEY = 'cal-token';
const KEY_U = 'cal-usuario';

export const getToken = () => localStorage.getItem(KEY);
export const getUsuario = () => {
  try { return JSON.parse(localStorage.getItem(KEY_U)) || null; } catch { return null; }
};
export function sair() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(KEY_U);
}

// Admin pode tudo; os demais, só os setores marcados
export const temSetor = (u, ...setores) =>
  !!u && (u.setores.includes('admin') || setores.some((s) => u.setores.includes(s)));

async function req(path, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  const r = await fetch(BASE + path, { ...opts, headers });
  if (r.status === 401 && t) {
    sair();
    window.dispatchEvent(new Event('sessao-expirada'));
  }
  if (r.status === 204) return null;
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.erro || `Erro ${r.status}`);
  return body;
}

const get = (p) => req(p);
const post = (p, b) => req(p, { method: 'POST', body: JSON.stringify(b || {}) });
const put = (p, b) => req(p, { method: 'PUT', body: JSON.stringify(b || {}) });

// ---- Sessão ----
export async function login(loginNome, senha) {
  const { token, usuario } = await post('/api/login', { login: loginNome, senha });
  localStorage.setItem(KEY, token);
  localStorage.setItem(KEY_U, JSON.stringify(usuario));
  return usuario;
}
export async function atualizarUsuario() {
  const u = await get('/api/me');
  localStorage.setItem(KEY_U, JSON.stringify(u));
  return u;
}
export const trocarSenha = (atual, nova) => put('/api/me/senha', { atual, nova });

// ---- Calendário ----
export const listarEventos = (ano) => get(`/api/eventos?ano=${ano}`);
export const listarTemas = (ano) => get(`/api/temas?ano=${ano}`);
export const criarEvento = (e) => post('/api/eventos', e);
export const salvarEvento = (id, e) => put(`/api/eventos/${id}`, e);
export const excluirEvento = (id) => req(`/api/eventos/${id}`, { method: 'DELETE' });
export const salvarTema = (ano, mes, tema) => put(`/api/temas/${ano}/${mes}`, { tema });

// ---- Usuários ----
export const listarUsuarios = () => get('/api/usuarios');
export const criarUsuario = (u) => post('/api/usuarios', u);
export const salvarUsuario = (id, u) => put(`/api/usuarios/${id}`, u);

// ---- Cadastro ----
export const listarCriancas = (ano) => get(`/api/criancas?ano=${ano}`);
export const listarResponsaveis = () => get('/api/responsaveis');
export const criarCrianca = (c) => post('/api/criancas', c);
export const salvarCrianca = (id, c) => put(`/api/criancas/${id}`, c);

// ---- Cobranças ----
export const lerConfig = (ano) => get(`/api/config/${ano}`);
export const salvarConfig = (ano, c) => put(`/api/config/${ano}`, c);
export const gerarCobrancas = (ano) => post(`/api/cobrancas/gerar/${ano}`);
export function listarCobrancas(ano, filtros = {}) {
  const q = new URLSearchParams({ ano, ...filtros });
  return get(`/api/cobrancas?${q}`);
}
export const darBaixa = (id, p) => post(`/api/cobrancas/${id}/pagamentos`, p);
export const cancelarPagamento = (id, motivo) => post(`/api/pagamentos/${id}/cancelar`, { motivo });
export const cancelarCobranca = (id, motivo) => post(`/api/cobrancas/${id}/cancelar`, { motivo });

// ---- Caixa ----
export const lerCaixa = (ano, mes) => get(`/api/caixa?ano=${ano}${mes ? `&mes=${mes}` : ''}`);
export const novaEntrada = (e) => post('/api/caixa/entrada', e);
export const novaSaida = (s) => post('/api/caixa/saida', s);
export const finalizarSaida = (id, d) => post(`/api/caixa/${id}/finalizar`, d);
export const cancelarLancamento = (id, motivo) => post(`/api/caixa/${id}/cancelar`, { motivo });

// ---- Comprovantes ----
export const enviarAnexo = (a) => post('/api/anexos', a);
export async function baixarAnexo(id) {
  const r = await fetch(`${BASE}/api/anexos/${id}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!r.ok) throw new Error('Não foi possível abrir o comprovante.');
  return r.blob();
}

// ---- Formulário dos pais ----
export const lerFicha = (id) => get(`/api/criancas/${id}/ficha`);
export const gerarLinkFicha = (id) => post(`/api/criancas/${id}/ficha/link`);
export const aprovarFicha = (id, obs) => post(`/api/fichas/${id}/aprovar`, { obs });
export const devolverFicha = (id, recado, dias) => post(`/api/fichas/${id}/devolver`, { recado, dias });
export const fichaPresencial = (id, obs) => post(`/api/fichas/${id}/presencial`, { obs });
