import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { SECOES, SECOES_DIRECAO, TERMO_IMAGEM, DECL_INSCRICAO, DECL_MEDICA, visivel, valoresPadrao, errosSecao, responsavelLegal, dataExtenso } from '../formulario.js';
import { paraBase64 } from '../util.js';
import Recorte3x4 from '../components/Recorte3x4.jsx';

// Página pública que o responsável abre pelo link do WhatsApp (sem login).
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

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
  const [foto, setFoto] = useState(null); // { mime, base64, url, original }
  const [recortar, setRecortar] = useState(null); // arquivo aguardando ajuste 3x4
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const assinatura = useRef(null);
  const original = useRef(null);
  const topo = useRef(null);
  const direcao = info?.tipo === 'DIRECAO';
  const SECS = direcao ? SECOES_DIRECAO : SECOES;
  const PASSOS = [...SECS.map((s) => s.titulo), 'Autorizações e assinatura'];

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
    if (passo < SECS.length) return errosSecao(SECS[passo], d);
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
    if (passo === SECS.length - 1 && !d.assinante_nome) set('assinante_nome', responsavelLegal(d).nome);
    if (passo < PASSOS.length - 1) irPara(passo + 1);
    else enviar();
  }

  // Foto escolhida (câmera ou galeria) vai primeiro para o ajuste 3x4
  function escolherFoto(e) {
    const arquivo = e.target.files[0];
    e.target.value = ''; // permite escolher a mesma foto de novo
    if (!arquivo) return;
    if (!arquivo.type.startsWith('image/')) return setErros({ foto: 'Escolha um arquivo de imagem (foto).' });
    setRecortar(arquivo);
    original.current = arquivo;
  }
  async function fotoPronta(blob) {
    setRecortar(null);
    try {
      setFoto({ mime: 'image/jpeg', base64: await paraBase64(blob), url: URL.createObjectURL(blob), original: original.current });
      setErros((x) => ({ ...x, foto: undefined }));
    } catch (err) {
      setErros({ foto: err.message });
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
        <h1>{direcao ? 'Ficha da Diretoria' : 'Ficha do Aventureiro'}</h1>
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
  const s = SECS[passo];
  const legal = responsavelLegal(d);

  return (
    <div className="fp">
      {cab}
      <main className="fp-corpo">
        {passo === 0 && (
          <div className="fp-intro">
            <p>Olá{direcao && <>, <b>{info.crianca}</b></>}! {direcao ? 'Esta é a sua ficha da diretoria do clube' : <>Esta é a ficha de <b>{info.crianca}</b></>} para 2027. Leva uns 10 minutos. O que você preencher fica salvo neste aparelho até enviar.</p>
            <p className="dica">Pode enviar até <b>{prazo}</b>.</p>
          </div>
        )}
        {info.recado && passo === 0 && (
          <div className="fp-recado"><b>Recado da direção:</b> {info.recado}</div>
        )}

        <div className="fp-passos" style={{ gridTemplateColumns: `repeat(${PASSOS.length}, 1fr)` }} aria-label={`Passo ${passo + 1} de ${PASSOS.length}`}>
          {PASSOS.map((p, i) => <span key={p} className={i < passo ? 'feito' : i === passo ? 'atual' : ''} />)}
        </div>
        <p className="fp-passo-n">Passo {passo + 1} de {PASSOS.length}</p>
        <h2 className="fp-h2">{PASSOS[passo]}</h2>

        {s && (
          <div className="fp-grade">
            {s.foto && (
              <div className="fp-campo largo fp-foto">
                <span className="fp-l">Foto 3x4 (opcional)</span>
                <div className="fp-foto-linha">
                  <div className="fp-foto-box">{foto ? <img src={foto.url} alt="Foto 3x4" /> : <span>{info.tem_foto ? 'Foto já enviada' : 'Sem foto'}</span>}</div>
                  <div className="fp-foto-bts">
                    <label className="btn-g fp-arq">Tirar foto<input type="file" accept="image/*" capture="environment" onChange={escolherFoto} /></label>
                    <label className="btn-g fp-arq">Escolher da galeria<input type="file" accept="image/*" onChange={escolherFoto} /></label>
                    {foto && <button type="button" className="link" onClick={() => setRecortar(foto.original)}>Ajustar de novo</button>}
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
                {direcao ? (
                  <>Eu, <b>{d.nome}</b>, nacionalidade {d.nacionalidade || '—'}, estado civil {d.estado_civil || '—'}, RG nº {d.rg || '—'}, CPF nº {d.cpf || '—'}, residente na {d.endereco || '—'}{d.numero && `, nº ${d.numero}`}, {d.bairro}, município de {d.cidade}/{d.estado}.</>
                ) : (
                  <><b>{d.nome}</b>, nacionalidade {d.nacionalidade || '—'}, menor de idade, neste ato devidamente representado(a) por seu(sua) responsável legal, <b>{legal.nome || '—'}</b>, nacionalidade {d.legal_nacionalidade || '—'}, estado civil {d.legal_estado_civil || '—'}, RG nº {d.legal_rg || '—'}, CPF nº {legal.cpf || '—'}, residente na {d.endereco || '—'}, {d.bairro}, município de {d.cidade}/{d.estado}.</>
                )}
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

        {recortar && <Recorte3x4 arquivo={recortar} onPronto={fotoPronta} onCancelar={() => setRecortar(null)} />}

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

// Quadro de assinatura com o dedo (ou mouse): caneta, borracha, desfazer e limpar.
// Cada traço fica guardado; "Desfazer" redesenha sem o último.
const Assinatura = forwardRef(function Assinatura({ onMudou }, ref) {
  const canvas = useRef(null);
  const tracos = useRef([]); // [{ borracha, pontos: [[x,y],...] }]
  const atual = useRef(null);
  const [borracha, setBorracha] = useState(false);
  const [qtd, setQtd] = useState(0);

  function prepararTraco(ctx, apagar) {
    ctx.globalCompositeOperation = apagar ? 'destination-out' : 'source-over';
    ctx.lineWidth = apagar ? 18 : 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111a3a';
  }
  function desenhar(ctx, t) {
    prepararTraco(ctx, t.borracha);
    ctx.beginPath();
    ctx.moveTo(...t.pontos[0]);
    if (t.pontos.length === 1) ctx.lineTo(t.pontos[0][0] + 0.1, t.pontos[0][1]);
    t.pontos.slice(1).forEach((pt) => ctx.lineTo(...pt));
    ctx.stroke();
  }
  function redesenhar() {
    const c = canvas.current;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.restore();
    tracos.current.forEach((t) => desenhar(ctx, t));
  }

  useEffect(() => {
    const c = canvas.current;
    const r = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * r;
    c.height = c.offsetHeight * r;
    c.getContext('2d').scale(r, r);
  }, []);

  const ponto = (e) => {
    const b = canvas.current.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top];
  };
  function inicio(e) {
    e.preventDefault();
    canvas.current.setPointerCapture(e.pointerId);
    atual.current = { borracha, pontos: [ponto(e)] };
    const ctx = canvas.current.getContext('2d');
    prepararTraco(ctx, borracha);
    ctx.beginPath();
    ctx.moveTo(...atual.current.pontos[0]);
  }
  function mover(e) {
    if (!atual.current) return;
    const pt = ponto(e);
    atual.current.pontos.push(pt);
    const ctx = canvas.current.getContext('2d');
    ctx.lineTo(...pt);
    ctx.stroke();
  }
  function fim() {
    if (!atual.current) return;
    tracos.current.push(atual.current);
    atual.current = null;
    setQtd(tracos.current.length);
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
  // Vazia = quase nenhum pixel de tinta (a borracha pode ter apagado tudo)
  function vazia() {
    const c = canvas.current;
    const px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let tinta = 0;
    for (let i = 3; i < px.length; i += 16) if (px[i] > 80 && ++tinta > 60) return false;
    return true;
  }
  useImperativeHandle(ref, () => ({
    vazia,
    png: () => canvas.current.toDataURL('image/png').split(',')[1],
  }));

  return (
    <div className="fp-ass">
      <canvas ref={canvas} className={borracha ? 'apagando' : ''} onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerCancel={fim} aria-label="Quadro de assinatura" />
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
    </div>
  );
});
