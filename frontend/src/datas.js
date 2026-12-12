export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const CATEGORIAS = {
  L: 'Igreja local',
  A: 'ACeAm',
  B: 'Igreja local + ACeAm',
  C: 'Clube de Aventureiros',
};
export const ETIQUETA = { L: 'Igreja local', A: 'ACeAm', B: 'Ambos', C: 'Aventureiros' };

// 'YYYY-MM-DD' -> Date local (sem deslocamento de fuso)
export function paraData(s) {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export const dd = (n) => String(n).padStart(2, '0');

export const semAcento = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
