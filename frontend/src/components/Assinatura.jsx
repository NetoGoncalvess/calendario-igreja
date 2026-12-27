import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';

// Quadro de assinatura com o dedo (ou mouse): caneta, borracha, desfazer, limpar e tela cheia.
// Os traços ficam guardados em coordenadas relativas (0 a 1), então a mesma assinatura
// aparece igual no quadro pequeno, na tela cheia e no PNG final. Proporção fixa 3:1.
const PROPORCAO = 3;
const BASE = 340; // largura de referência para a espessura do traço

const Assinatura = forwardRef(function Assinatura({ onMudou }, ref) {
  const pequeno = useRef(null);
  const grande = useRef(null);
  const tracos = useRef([]); // [{ borracha, pontos: [[x,y] 0..1] }]
  const atual = useRef(null);
  const [borracha, setBorracha] = useState(false);
  const [qtd, setQtd] = useState(0);
  const [cheia, setCheia] = useState(false);
  const [tamGrande, setTamGrande] = useState({ w: 600, h: 200 });

  function estilo(ctx, apagar, w) {
    ctx.globalCompositeOperation = apagar ? 'destination-out' : 'source-over';
    ctx.lineWidth = (apagar ? 18 : 2.6) * (w / BASE);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111a3a';
  }
  function desenharTraco(ctx, t, w, h) {
    estilo(ctx, t.borracha, w);
    ctx.beginPath();
    const [x0, y0] = t.pontos[0];
    ctx.moveTo(x0 * w, y0 * h);
    if (t.pontos.length === 1) ctx.lineTo(x0 * w + 0.1, y0 * h);
    t.pontos.slice(1).forEach(([x, y]) => ctx.lineTo(x * w, y * h));
    ctx.stroke();
  }
  // Ajusta o canvas à tela (nítido em telas retina) e redesenha tudo
  function preparar(c) {
    if (!c) return;
    const r = window.devicePixelRatio || 1;
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    c.width = Math.round(w * r);
    c.height = Math.round(h * r);
    const ctx = c.getContext('2d');
    ctx.setTransform(r, 0, 0, r, 0, 0);
    ctx.clearRect(0, 0, w, h);
    tracos.current.forEach((t) => desenharTraco(ctx, t, w, h));
  }
  const redesenhar = () => { preparar(pequeno.current); preparar(grande.current); };

  // Quadro pequeno: prepara e acompanha mudanças de tamanho
  useLayoutEffect(() => {
    preparar(pequeno.current);
    const ro = new ResizeObserver(() => preparar(pequeno.current));
    ro.observe(pequeno.current);
    return () => ro.disconnect();
  }, []);

  // Tela cheia: maior quadro 3:1 que cabe, trava a rolagem da página
  useLayoutEffect(() => {
    if (!cheia) return undefined;
    const medir = () => {
      const w = Math.min(window.innerWidth - 32, (window.innerHeight - 190) * PROPORCAO, 1100);
      setTamGrande({ w: Math.round(w), h: Math.round(w / PROPORCAO) });
    };
    medir();
    window.addEventListener('resize', medir);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('resize', medir); document.body.style.overflow = antes; };
  }, [cheia]);
  useLayoutEffect(() => { if (cheia) preparar(grande.current); }, [cheia, tamGrande]);

  // iPad/iPhone: impede seleção de texto, lupa e rolagem enquanto desenha
  useEffect(() => {
    const parar = (e) => e.preventDefault();
    const cs = [pequeno.current, grande.current].filter(Boolean);
    cs.forEach((c) => {
      c.addEventListener('touchstart', parar, { passive: false });
      c.addEventListener('touchmove', parar, { passive: false });
    });
    return () => cs.forEach((c) => {
      c.removeEventListener('touchstart', parar);
      c.removeEventListener('touchmove', parar);
    });
  }, [cheia]);

  const ponto = (e) => {
    const b = e.currentTarget.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(1, Math.max(0, (e.clientY - b.top) / b.height))];
  };
  function inicio(e) {
    e.preventDefault();
    const c = e.currentTarget;
    c.setPointerCapture(e.pointerId);
    atual.current = { borracha, pontos: [ponto(e)], c };
  }
  function mover(e) {
    const a = atual.current;
    if (!a || a.c !== e.currentTarget) return;
    a.pontos.push(ponto(e));
    // desenha só o último pedaço no canvas em uso
    const c = a.c;
    const ctx = c.getContext('2d');
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    desenharTraco(ctx, { borracha: a.borracha, pontos: a.pontos.slice(-2) }, w, h);
  }
  function fim() {
    const a = atual.current;
    if (!a) return;
    tracos.current.push({ borracha: a.borracha, pontos: a.pontos });
    atual.current = null;
    setQtd(tracos.current.length);
    if (a.c === grande.current) preparar(pequeno.current);
    onMudou?.();
  }
  function desfazer() {
    tracos.current.pop();
    setQtd(tracos.current.length);
    redesenhar();
  }
  function limpar() {
    tracos.current = [];
    setQtd(0);
    setBorracha(false);
    redesenhar();
  }

  // Imagem final em boa resolução (1200x400), sem depender do tamanho da tela
  function exportar() {
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 400;
    const ctx = c.getContext('2d');
    tracos.current.forEach((t) => desenharTraco(ctx, t, 1200, 400));
    return c;
  }
  useImperativeHandle(ref, () => ({
    vazia: () => {
      const px = exportar().getContext('2d').getImageData(0, 0, 1200, 400).data;
      let tinta = 0;
      for (let i = 3; i < px.length; i += 16) if (px[i] > 80 && ++tinta > 60) return false;
      return true;
    },
    png: () => exportar().toDataURL('image/png').split(',')[1],
  }));

  const ferramentas = (
    <div className="fp-ass-bts" role="toolbar" aria-label="Ferramentas da assinatura">
      <button type="button" aria-pressed={!borracha} onClick={() => setBorracha(false)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19l-4 1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
        Caneta
      </button>
      <button type="button" aria-pressed={borracha} onClick={() => setBorracha(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 20h12M5 15l8-8 6 6-6 6H9z M9 11l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
        Borracha
      </button>
      <button type="button" onClick={desfazer} disabled={!qtd}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        Desfazer
      </button>
      <button type="button" onClick={limpar} disabled={!qtd}>Limpar tudo</button>
    </div>
  );
  const eventos = { onPointerDown: inicio, onPointerMove: mover, onPointerUp: fim, onPointerCancel: fim, onContextMenu: (e) => e.preventDefault() };

  return (
    <div className="fp-ass sem-selecao">
      <button type="button" className="btn-p ass-cheia-bt" onClick={() => setCheia(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        Assinar em tela cheia
      </button>
      <div className="ass-quadro">
        <canvas ref={pequeno} className={borracha ? 'apagando' : ''} {...eventos} aria-label="Quadro de assinatura" />
        <span className="ass-linha" aria-hidden="true" />
      </div>
      {ferramentas}

      {cheia && (
        <div className="ass-cheia sem-selecao" role="dialog" aria-modal="true" aria-label="Assinatura em tela cheia">
          <div className="ass-cheia-topo">
            <h2>Assine no quadro</h2>
            <p>Use o dedo. Se tiver espaço pequeno, deite o aparelho.</p>
          </div>
          <div className="ass-quadro" style={{ width: tamGrande.w, height: tamGrande.h }}>
            <canvas ref={grande} className={borracha ? 'apagando' : ''} {...eventos} aria-label="Quadro de assinatura grande" />
            <span className="ass-linha" aria-hidden="true" />
          </div>
          {ferramentas}
          <button type="button" className="btn-p ass-concluir" onClick={() => setCheia(false)}>Concluir</button>
        </div>
      )}
    </div>
  );
});

export default Assinatura;
