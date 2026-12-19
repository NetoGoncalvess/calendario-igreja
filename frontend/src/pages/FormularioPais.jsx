import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { SECOES, TERMO_IMAGEM, DECL_INSCRICAO, DECL_MEDICA, visivel, valoresPadrao, errosSecao, responsavelLegal, dataExtenso } from '../formulario.js';
import { comprimir, paraBase64 } from '../util.js';

// Página pública que o responsável abre pelo link do WhatsApp (sem login).
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const PASSOS = [...SECOES.map((s) => s.titulo), 'Autorizações e assinatura'];

const MENSAGENS = {
  ENVIADO: ['Ficha recebida', 'Obrigado! A direção do clube vai conferir as informações. Se precisar corrigir algo, você receberá um novo aviso.'],
  APROVADO: ['Ficha aprovada', 'A ficha já foi conferida e aprovada pela direção do clube. Obrigado!'],
  VENCIDO: ['Prazo encerrado', 'O prazo deste link terminou. Fale com a direção do clube para receber um novo link.'],
  PRESENCIAL: ['Vamos resolver pessoalmente', 'A direção do clube vai completar esta ficha com você pessoalmente.'],
  CANCELADO: ['Link cancelado', 'Este link não vale mais. Fale com a direção do clube.'],
};

export default function FormularioPais({ token }) {
  const chave = `ficha-rascunho-${token}`;
  const [info, setInfo] = useState(null);
  const [erroGeral, setErroGeral] = useState('');
  const [d, setD] = useState({});
  const [passo, setPasso] = useState(0);
  const [erros, setErros] = useState({});
  const [foto, setFoto] = useState(null); // { mime, base64, url }
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const assinatura = useRef(null);
  const topo = useRef(null);

  useEffect(() => {
    fetch(`${BASE}/api/formulario/${token}`)
      .then(async (r) => {
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(b.erro || 'Não foi possível abrir a ficha.');
        setInfo(b);
        if (b.estado === 'ABERTO') {
          let rasc = null;
          try { rasc = JSON.parse(localStorage.getItem(chave)); } catch { /* sem rascunho */ }
          const base = valoresPadrao(b.dados || {});
          // Recado novo da direção: começa do que foi enviado; senão, continua o rascunho
          setD(rasc && !b.recado ? { ...base, ...rasc } : base);
        }
      })
      .catch((e) => setErroGeral(e.message));
  }, [token]);

  // Rascunho no aparelho: se fechar o navegador, continua de onde parou
  useEffect(() => {
    if (info?.estado === 'ABERTO' && Object.keys(d).length) {
      try { localStorage.setItem(chave, JSON.stringify(d)); } catch { /* sem armazenamento */ }
    }
  }, [d]);

  const set = (k, v) => {
    setD((x) => ({ ...x, [k]: v }));
    if (erros[k]) setErros((e) => ({ ...e, [k]: undefined }));
  };

  function irPara(n) {
    setPasso(n);
    setErros({});
    topo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function errosPasso() {
    if (passo < SECOES.length) return errosSecao(SECOES[passo], d);
    const e = {};
    if (!d.aceite_inscricao) e.aceite_inscricao = 'Marque para continuar';
    if (!d.aceite_medica) e.aceite_medica = 'Marque para continuar';
    if (!d.imagem) e.imagem = 'Escolha uma opção';
    if (!String(d.assinante_nome || '').trim()) e.assinante_nome = 'Obrigatório';
    if (assinatura.current?.vazia()) e.assinatura = 'Assine com o dedo no quadro';
    return e;
  }

  function avancar() {
    const e = errosPasso();
    if (Object.keys(e).length) {
      setErros(e);
      setTimeout(() => document.querySelector('.fp-erro')?.closest('.fp-campo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
      return;
    }
    if (passo === SECOES.length - 1 && !d.assinante_nome) set('assinante_nome', responsavelLegal(d).nome);
    if (passo < PASSOS.length - 1) irPara(passo + 1);
    else enviar();
  }

  async function escolherFoto(arquivo) {
    if (!arquivo) return;
    try {
      const blob = await comprimir(arquivo, 900);
      setFoto({ mime: 'image/jpeg', base64: await paraBase64(blob), url: URL.createObjectURL(blob) });
    } catch (e) {
      setErros({ foto: e.message });
    }
  }

  async function enviar() {
    setEnviando(true);
    setErroGeral('');
    try {
      const r = await fetch(`${BASE}/api/formulario/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dados: { ...d, assinado_em: new Date().toISOString() },
          foto: foto && { mime: foto.mime, base64: foto.base64 },
          assinatura: assinatura.current.png(),
        }),
      });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.erro || 'Não foi possível enviar.');
      try { localStorage.removeItem(chave); } catch { /* ok */ }
      setEnviado(true);
      window.scrollTo(0, 0);
    } catch (e) {
      setErroGeral(e.message);
    } finally {
      setEnviando(false);
    }
  }

  const cab = (
    <header className="fp-topo" ref={topo}>
      <img src="/logo-192.png" alt="" width="56" height="56" />
      <div>
        <h1>Ficha do Aventureiro</h1>
        <p>Clube de Aventureiros Edificadores · IASD Raiz</p>
      </div>
    </header>
  );

  if (erroGeral && !info) return <div className="fp">{cab}<main className="fp-corpo"><div className="fp-aviso"><h2>Link inválido</h2><p>{erroGeral}</p></div></main></div>;
  if (!info) return <div className="fp">{cab}<main className="fp-corpo"><p className="vazio">Carregando…</p></main></div>;
  if (enviado || info.estado !== 'ABERTO') {
    const [t, m] = MENSAGENS[enviado ? 'ENVIADO' : info.estado] || MENSAGENS.CANCELADO;
    return <div className="fp">{cab}<main className="fp-corpo"><div className="fp-aviso ok"><h2>{t}</h2><p>{m}</p></div></main></div>;
  }

  const prazo = new Date(info.expira_em).toLocaleDateString('pt-BR');
  const s = SECOES[passo];
  const legal = responsavelLegal(d);

  return (
    <div className="fp">
      {cab}
      <main className="fp-corpo">
        {passo === 0 && (
          <div className="fp-intro">
            <p>Olá! Esta é a ficha de <b>{info.crianca}</b> para 2027. Leva uns 10 minutos. O que você preencher fica salvo neste aparelho até enviar.</p>
            <p className="dica">Pode enviar até <b>{prazo}</b>.</p>
          </div>
        )}
        {info.recado && passo === 0 && (
          <div className="fp-recado"><b>Recado da direção:</b> {info.recado}</div>
        )}

        <div className="fp-passos" aria-label={`Passo ${passo + 1} de ${PASSOS.length}`}>
          {PASSOS.map((p, i) => <span key={p} className={i < passo ? 'feito' : i === passo ? 'atual' : ''} />)}
        </div>
        <p className="fp-passo-n">Passo {passo + 1} de {PASSOS.length}</p>
        <h2 className="fp-h2">{PASSOS[passo]}</h2>

        {s && (
          <div className="fp-grade">
            {s.id === 'crianca' && (
              <div className="fp-campo largo fp-foto">
                <span className="fp-l">Foto 3x4 (opcional)</span>
                <div className="fp-foto-linha">
                  <div className="fp-foto-box">{foto ? <img src={foto.url} alt="Foto da criança" /> : <span>{info.tem_foto ? 'Foto já enviada' : 'Sem foto'}</span>}</div>
                  <div className="fp-foto-bts">
                    <label className="btn-g fp-arq">Tirar foto<input type="file" accept="image/*" capture="user" onChange={(e) => escolherFoto(e.target.files[0])} /></label>
                    <label className="btn-g fp-arq">Escolher da galeria<input type="file" accept="image/*" onChange={(e) => escolherFoto(e.target.files[0])} /></label>
                  </div>
                </div>
                {erros.foto && <small className="fp-erro">{erros.foto}</small>}
              </div>
            )}
            {s.campos.filter((c) => visivel(c, d)).map((c, i) =>
              c.h ? (
                <div key={`h${i}`} className="fp-sub largo"><h3>{c.h}</h3>{c.dica && <p className="dica">{c.dica}</p>}</div>
              ) : (
                <Campo key={c.k} c={c} d={d} set={set} erro={erros[c.k]} />
              )
            )}
          </div>
        )}

        {!s && (
          <div className="fp-termos">
            <label className={`fp-aceite${erros.aceite_inscricao ? ' tem-erro' : ''}`}>
              <input type="checkbox" checked={!!d.aceite_inscricao} onChange={(e) => set('aceite_inscricao', e.target.checked)} />
              <span>{DECL_INSCRICAO}</span>
            </label>
            {erros.aceite_inscricao && <small className="fp-erro">{erros.aceite_inscricao}</small>}

            <label className={`fp-aceite${erros.aceite_medica ? ' tem-erro' : ''}`}>
              <input type="checkbox" checked={!!d.aceite_medica} onChange={(e) => set('aceite_medica', e.target.checked)} />
              <span>{DECL_MEDICA}</span>
            </label>
            {erros.aceite_medica && <small className="fp-erro">{erros.aceite_medica}</small>}

            <div className="fp-campo largo">
              <h3>Termo de autorização de uso de imagem</h3>
              <p className="fp-termo">
                <b>{d.nome}</b>, nacionalidade {d.nacionalidade || '—'}, menor de idade, neste ato devidamente representado(a) por seu(sua) responsável legal, <b>{legal.nome || '—'}</b>, nacionalidade {d.legal_nacionalidade || '—'}, estado civil {d.legal_estado_civil || '—'}, RG nº {d.legal_rg || '—'}, CPF nº {legal.cpf || '—'}, residente na {d.endereco || '—'}, {d.bairro}, município de {d.cidade}/{d.estado}.
              </p>
              <p className="fp-termo">{TERMO_IMAGEM}</p>
              <div className="fp-op">
                {['Autorizo', 'Não autorizo'].map((o) => (
                  <label key={o} className={d.imagem === o ? 'on' : ''}>
                    <input type="radio" name="imagem" checked={d.imagem === o} onChange={() => set('imagem', o)} /> {o}
                  </label>
                ))}
              </div>
              {erros.imagem && <small className="fp-erro">{erros.imagem}</small>}
            </div>

            <Campo c={{ k: 'assinante_nome', l: 'Nome de quem assina', largo: true }} d={d} set={set} erro={erros.assinante_nome} />
            <div className="fp-campo largo">
              <span className="fp-l">Assinatura (use o dedo)</span>
              <Assinatura ref={assinatura} onMudou={() => erros.assinatura && setErros((e) => ({ ...e, assinatura: undefined }))} />
              {erros.assinatura && <small className="fp-erro">{erros.assinatura}</small>}
              <p className="dica">{d.cidade || 'Manaus'}, {dataExtenso()}.</p>
            </div>
          </div>
        )}

        {erroGeral && <p className="erro">{erroGeral}</p>}
        {Object.values(erros).some(Boolean) && <p className="erro">Confira os campos marcados em vermelho.</p>}

        <div className="fp-nav">
          {passo > 0 && <button className="btn-g" onClick={() => irPara(passo - 1)}>Voltar</button>}
          <button className="btn-p" onClick={avancar} disabled={enviando}>
            {passo < PASSOS.length - 1 ? 'Próximo' : enviando ? 'Enviando…' : 'Enviar ficha'}
          </button>
        </div>
      </main>
    </div>
  );
}

function Campo({ c, d, set, erro }) {
  const v = d[c.k];
  const id = `f-${c.k}`;
  let ctrl;
  if (c.t === 'radio') {
    ctrl = (
      <div className="fp-op" role="radiogroup" aria-labelledby={`${id}-l`}>
        {c.op.map((o) => (
          <label key={o} className={v === o ? 'on' : ''}><input type="radio" name={c.k} checked={v === o} onChange={() => set(c.k, o)} /> {o}</label>
        ))}
      </div>
    );
  } else if (c.t === 'checks') {
    const lista = v || [];
    ctrl = (
      <div className="fp-op" aria-labelledby={`${id}-l`}>
        {c.op.map((o) => (
          <label key={o} className={lista.includes(o) ? 'on' : ''}>
            <input
              type="checkbox"
              checked={lista.includes(o)}
              onChange={(e) => {
                const unicas = c.unicas || [];
                // "Nenhuma" e "Primeira vez" não combinam com as classes (nem entre si)
                const nova = !e.target.checked ? lista.filter((x) => x !== o)
                  : unicas.includes(o) ? [o] : [...lista.filter((x) => !unicas.includes(x)), o];
                set(c.k, nova);
              }}
            /> {o}
          </label>
        ))}
      </div>
    );
  } else if (c.t === 'sn') {
    ctrl = (
      <>
        <div className="fp-op" role="radiogroup" aria-labelledby={`${id}-l`}>
          {['Sim', 'Não'].map((o) => (
            <label key={o} className={v === o ? 'on' : ''}><input type="radio" name={c.k} checked={v === o} onChange={() => set(c.k, o)} /> {o}</label>
          ))}
        </div>
        {v === 'Sim' && <input className="fp-det" placeholder={c.det} value={d[`${c.k}_det`] || ''} onChange={(e) => set(`${c.k}_det`, e.target.value)} aria-label={`${c.l} ${c.det}`} />}
      </>
    );
  } else if (c.t === 'select') {
    ctrl = (
      <select id={id} value={v || ''} onChange={(e) => set(c.k, e.target.value)}>
        <option value="">Escolha…</option>
        {c.op.map((o) => <option key={o}>{o}</option>)}
      </select>
    );
  } else if (c.t === 'area') {
    ctrl = <textarea id={id} rows={2} value={v || ''} onChange={(e) => set(c.k, e.target.value)} />;
  } else {
    const tipo = { date: 'date', email: 'email', tel: 'tel' }[c.t] || 'text';
    const modo = { cpf: 'numeric', cep: 'numeric', tel: 'tel' }[c.t];
    ctrl = <input id={id} type={tipo} inputMode={modo} value={v || ''} onChange={(e) => set(c.k, e.target.value)} autoComplete="off" />;
  }
  return (
    <div className={`fp-campo${c.largo || ['checks', 'sn', 'area'].includes(c.t) ? ' largo' : ''}${erro ? ' tem-erro' : ''}`}>
      <label className="fp-l" id={`${id}-l`} htmlFor={['radio', 'checks', 'sn'].includes(c.t) ? undefined : id}>
        {c.l}{c.req && <span className="fp-req"> *</span>}
      </label>
      {ctrl}
      {c.dica && <small className="dica">{c.dica}</small>}
      {erro && <small className="fp-erro">{erro}</small>}
    </div>
  );
}

// Quadro de assinatura com o dedo (ou mouse)
const Assinatura = forwardRef(function Assinatura({ onMudou }, ref) {
  const canvas = useRef(null);
  const tracos = useRef(0);
  const desenhando = useRef(false);

  useEffect(() => {
    const c = canvas.current;
    const r = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * r;
    c.height = c.offsetHeight * r;
    const ctx = c.getContext('2d');
    ctx.scale(r, r);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111a3a';
  }, []);

  const ponto = (e) => {
    const b = canvas.current.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  function inicio(e) {
    e.preventDefault();
    canvas.current.setPointerCapture(e.pointerId);
    desenhando.current = true;
    const ctx = canvas.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(...ponto(e));
  }
  function mover(e) {
    if (!desenhando.current) return;
    const ctx = canvas.current.getContext('2d');
    ctx.lineTo(...ponto(e));
    ctx.stroke();
    tracos.current++;
  }
  function fim() {
    if (desenhando.current) onMudou?.();
    desenhando.current = false;
  }
  function limpar() {
    const c = canvas.current;
    c.getContext('2d').clearRect(0, 0, c.width, c.height);
    tracos.current = 0;
  }
  useImperativeHandle(ref, () => ({
    vazia: () => tracos.current < 5,
    png: () => canvas.current.toDataURL('image/png').split(',')[1],
  }));

  return (
    <div className="fp-ass">
      <canvas ref={canvas} onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim} aria-label="Quadro de assinatura" />
      <button type="button" className="link" onClick={limpar}>Limpar</button>
    </div>
  );
});
