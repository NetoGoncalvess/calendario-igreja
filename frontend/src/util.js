import { enviarAnexo } from './api.js';
import { MESES } from './datas.js';

// Dinheiro guardado em centavos
export const reais = (c) =>
  (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// "30", "30,5", "1.234,56", "R$ 30,00" → centavos (ou null)
export function paraCentavos(txt) {
  const s = String(txt ?? '').replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}
export const paraCampo = (c) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

// Data de hoje no fuso do aparelho (YYYY-MM-DD)
export function hoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const dataBR = (s) => (s ? s.split('-').reverse().join('/') : '');

export const nomeCobranca = (c) =>
  c.tipo === 'AVENTURI' ? 'AVENTURI' : c.tipo === 'INSCRICAO' ? 'Inscrição' : `Mensalidade ${MESES[c.mes - 1]}`;

// Cobrança tirada da configuração (ex.: mês desmarcado) não precisa aparecer
export const visivel = (c) => !(c.cancelada && c.cancel_motivo === 'Retirada da configuração');

// Situação de uma cobrança
export function situacao(c) {
  if (c.cancelada) return { k: 'cancelada', t: 'Cancelada' };
  if (c.pago >= c.valor) return { k: 'paga', t: 'Paga' };
  const atrasada = c.vencimento && c.vencimento < hoje();
  if (c.pago > 0) return { k: atrasada ? 'atrasada' : 'parcial', t: `Parcial · falta ${reais(c.valor - c.pago)}` };
  return atrasada ? { k: 'atrasada', t: 'Atrasada' } : { k: 'aberta', t: 'Em aberto' };
}

// Comprime foto (máx. 1600px, JPEG) e envia. PDF vai como está (até 5 MB).
export async function enviarArquivo(arquivo) {
  if (!arquivo) throw new Error('Anexe o comprovante.');
  let blob = arquivo;
  let mime = arquivo.type;
  let nome = arquivo.name || 'comprovante';
  if (mime.startsWith('image/')) {
    blob = await comprimir(arquivo);
    mime = 'image/jpeg';
    nome = nome.replace(/\.[^.]+$/, '') + '.jpg';
  } else if (mime !== 'application/pdf') {
    throw new Error('Envie uma foto ou um PDF.');
  }
  if (blob.size > 5 * 1024 * 1024) throw new Error('Arquivo maior que 5 MB.');
  const base64 = await paraBase64(blob);
  const { id } = await enviarAnexo({ nome, mime, base64 });
  return id;
}

export function comprimir(arquivo, max = 1600) {
  return new Promise((ok, falha) => {
    const img = new Image();
    const url = URL.createObjectURL(arquivo);
    img.onload = () => {

      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? ok(b) : falha(new Error('Não foi possível ler a foto.'))), 'image/jpeg', 0.8);
    };
    img.onerror = () => falha(new Error('Não foi possível ler a foto.'));
    img.src = url;
  });
}

export function paraBase64(blob) {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => falha(new Error('Não foi possível ler o arquivo.'));
    r.readAsDataURL(blob);
  });
}
