import { useEffect, useState } from 'react';

// Tema claro/escuro: salvo no aparelho; botão do topo e menu lateral ficam em sincronia
export function usarTema() {
  const sistema = () => (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const ler = () => { try { return localStorage.getItem('tema') || sistema(); } catch { return sistema(); } };
  const [tema, setTema] = useState(ler);
  useEffect(() => {
    const h = () => setTema(ler());
    window.addEventListener('tema-mudou', h);
    return () => window.removeEventListener('tema-mudou', h);
  }, []);
  function trocar() {
    const novo = tema === 'dark' ? 'light' : 'dark';
    document.documentElement.style.colorScheme = novo;
    try { localStorage.setItem('tema', novo); } catch { /* sem armazenamento */ }
    setTema(novo);
    window.dispatchEvent(new Event('tema-mudou'));
  }
  return [tema, trocar];
}
