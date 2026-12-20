import { useEffect, useRef, useState } from 'react';

// Ajuste da foto em 3x4: arrastar para centralizar, zoom (dois dedos, barra ou rodinha) e girar.
// Entrega um JPEG 600x800 (proporção 3:4).
const SAIDA_L = 600;
const SAIDA_A = 800;

export default function Recorte3x4({ arquivo, onPronto, onCancelar }) {
  const canvas = useRef(null);
  const caixa = useRef(null);
  const [img, setImg] = useState(null);
  const [erro, setErro] = useState('');
  const [zoom, setZoom] = useState(1); // 1 = foto cobrindo a moldura inteira
  const [giro, setGiro] = useState(0); // 0, 90, 180, 270
  const [pos, setPos] = useState({ x: 0, y: 0 }); // deslocamento do centro (px da tela)
  const [tam, setTam] = useState({ w: 270, h: 360 });
  const toques = useRef(new Map());
  const pinca = useRef(null);

  // Carrega a imagem (o navegador já corrige a orientação da câmera)
  useEffect(() => {
    const url = URL.createObjectURL(arquivo);
    const i = new Image();
    i.onload = () => setImg(i);
    i.onerror = () => setErro('Não foi possível abrir esta imagem. Tente outra foto.');
    i.src = url;
    return () => URL.revokeObjectURL(url);
  }, [arquivo]);

  // Tamanho da moldura conforme a tela
  useEffect(() => {
    const medir = () => {
      const w = Math.min(320, window.innerWidth - 48, (window.innerHeight - 260) * 0.75);
      setTam({ w: Math.round(w), h: Math.round((w * 4) / 3) });
    };
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, []);

  const deitada = giro % 180 !== 0;
  const iw = img ? (deitada ? img.height : img.width) : 1;
  const ih = img ? (deitada ? img.width : img.height) : 1;
  const escalaMin = Math.max(tam.w / iw, tam.h / ih);
  const escala = escalaMin * zoom;

  // Não deixa aparecer borda vazia dentro da moldura
  function limitar(p, z = zoom) {
    const s = escalaMin * z;
    const mx = Math.max(0, (iw * s - tam.w) / 2);
    const my = Math.max(0, (ih * s - tam.h) / 2);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  }

  function desenhar(ctx, w, h, fator) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2 + pos.x * fator, h / 2 + pos.y * fator);
    ctx.rotate((giro * Math.PI) / 180);
    const s = escala * fator;
    ctx.drawImage(img, (-img.width * s) / 2, (-img.height * s) / 2, img.width * s, img.height * s);
    ctx.restore();
  }

  useEffect(() => {
    if (!img) return;
    const c = canvas.current;
    const r = window.devicePixelRatio || 1;
    c.width = tam.w * r;
    c.height = tam.h * r;
    desenhar(c.getContext('2d'), c.width, c.height, r);
  }, [img, zoom, giro, pos, tam]);

  // ---- Arrastar e pinça ----
  function baixo(e) {
    caixa.current.setPointerCapture(e.pointerId);
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) {
      const [a, b] = [...toques.current.values()];
      pinca.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom };
    }
  }
  function mover(e) {
    const antes = toques.current.get(e.pointerId);
    if (!antes) return;
    const agora = { x: e.clientX, y: e.clientY };
    toques.current.set(e.pointerId, agora);
    if (toques.current.size === 2 && pinca.current) {
      const [a, b] = [...toques.current.values()];
      mudarZoom((pinca.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinca.current.d);
    } else if (toques.current.size === 1) {
      setPos((p) => limitar({ x: p.x + agora.x - antes.x, y: p.y + agora.y - antes.y }));
    }
  }
  function cima(e) {
    toques.current.delete(e.pointerId);
    if (toques.current.size < 2) pinca.current = null;
  }
  function mudarZoom(z) {
    const novo = Math.min(4, Math.max(1, z));
    setZoom(novo);
    setPos((p) => limitar(p, novo));
  }
  function girar() {
    setGiro((g) => (g + 90) % 360);
    setZoom(1);
    setPos({ x: 0, y: 0 });
  }

  function usar() {
    const c = document.createElement('canvas');
    c.width = SAIDA_L;
    c.height = SAIDA_A;
    desenhar(c.getContext('2d'), SAIDA_L, SAIDA_A, SAIDA_L / tam.w);
    c.toBlob((blob) => blob && onPronto(blob), 'image/jpeg', 0.88);
  }

  return (
    <div className="rc-fundo" role="dialog" aria-modal="true" aria-label="Ajustar foto 3x4">
      <div className="rc">
        <h2>Ajustar foto 3x4</h2>
        <p className="rc-dica">Arraste para centralizar e use dois dedos (ou a barra) para aproximar. Deixe o rosto dentro da marcação.</p>
        {erro ? <p className="fp-erro">{erro}</p> : (
          <div
            ref={caixa}
            className="rc-moldura"
            style={{ width: tam.w, height: tam.h }}
            onPointerDown={baixo}
            onPointerMove={mover}
            onPointerUp={cima}
            onPointerCancel={cima}
            onWheel={(e) => mudarZoom(zoom * (e.deltaY < 0 ? 1.08 : 0.92))}
          >
            <canvas ref={canvas} style={{ width: tam.w, height: tam.h }} />
            {/* guia do rosto e dos ombros */}
            <svg className="rc-guia" viewBox="0 0 300 400" aria-hidden="true">
              <ellipse cx="150" cy="165" rx="78" ry="100" />
              <path d="M30 400 C 40 320, 100 290, 150 290 C 200 290, 260 320, 270 400" />
            </svg>
            {!img && <span className="rc-carregando">Carregando…</span>}
          </div>
        )}
        <div className="rc-controles">
          <span aria-hidden="true">−</span>
          <input type="range" min="1" max="4" step="0.01" value={zoom} onChange={(e) => mudarZoom(Number(e.target.value))} aria-label="Zoom" />
          <span aria-hidden="true">+</span>
          <button type="button" className="btn-g" onClick={girar} aria-label="Girar foto">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            Girar
          </button>
        </div>
        <div className="rc-bts">
          <button type="button" className="btn-g" onClick={onCancelar}>Cancelar</button>
          <button type="button" className="btn-p" onClick={usar} disabled={!img}>Usar esta foto</button>
        </div>
      </div>
    </div>
  );
}
