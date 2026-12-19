import { useEffect, useState } from 'react';
import * as api from '../api.js';
import Modal from './Modal.jsx';
import PdfModal from './PdfModal.jsx';
import { secoesDe, visivel, mostrar, responsavelLegal, dataExtenso } from '../formulario.js';
import { pdfFicha, nomeArquivo } from '../pdf.js';

// Bloco "Formulário dos pais" dentro da ficha da criança (setor secretaria)
const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
export const ESTADO_FICHA = {
  ABERTO: ['Com o responsável', 'aberta'],
  VENCIDO: ['Prazo vencido', 'atrasada'],
  ENVIADO: ['Para conferir', 'conferir'],
  APROVADO: ['Ficha aprovada', 'paga'],
  PRESENCIAL: ['Resolver presencial', 'cancelada'],
};

function linkDe(token) {
  return `${location.origin}/ficha/${token}`;
}
function whatsapp(tel, texto) {
  let n = String(tel || '').replace(/\D/g, '');
  if (n.length === 10 || n.length === 11) n = `55${n}`;
  return `https://wa.me/${n.length >= 12 ? n : ''}?text=${encodeURIComponent(texto)}`;
}

export default function FormularioBloco({ crianca: k, onMudou }) {
  const [f, setF] = useState(null);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [ver, setVer] = useState(null); // 'conferir' | 'aprovada'
  const [presencial, setPresencial] = useState(false);

  async function carregar() {
    try {
      setF(await api.lerFicha(k.id));
    } catch (e) {
      setErro(e.message);
    }
  }
  useEffect(() => { carregar(); }, [k.id]);

  async function gerar() {
    setAguarde(true);
    setErro('');
    try {
      await api.gerarLinkFicha(k.id);
      await carregar();
      onMudou?.();
    } catch (e) {
      setErro(e.message);
    } finally {
      setAguarde(false);
    }
  }

  const titulo = k.tipo === 'DIRECAO' ? 'Ficha da direção' : 'Ficha do aventureiro';
  if (!f) return <section className="bloco-form"><h4>{titulo}</h4><p className="dica">{erro || 'Carregando…'}</p></section>;

  const a = f.atual;
  const est = a?.estado;
  const url = a && linkDe(a.token);
  const texto = a && (k.tipo === 'DIRECAO'
    ? `Olá, ${k.nome.split(' ')[0]}! ${a.recado ? 'Precisamos de um ajuste na sua ficha da direção' : 'Por favor, preencha a sua ficha da direção'} do Clube de Aventureiros Edificadores para 2027 (dados pessoais, ficha médica e autorizações) neste link:\n${url}\n\nO link vale até ${dataBR(a.expira_em)}.`
    : `Olá! Aqui é da direção do Clube de Aventureiros Edificadores. ${a.recado ? 'Precisamos de um ajuste na ficha' : 'Por favor, preencha a ficha'} de ${k.nome} para 2027 (inscrição, ficha médica e autorizações) neste link:\n${url}\n\nO link vale até ${dataBR(a.expira_em)}.`);
  const tel = k.telefone || k.telefone2;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      window.prompt('Copie o link:', url);
    }
  }

  return (
    <section className="bloco-form">
      <div className="bloco-form-cab">
        <h4>{titulo}</h4>
        {est && <span className={`pill ${ESTADO_FICHA[est][1]}`}>{ESTADO_FICHA[est][0]}</span>}
      </div>

      {!a && <p className="dica">Ainda não foi enviado o formulário. Gere o link e mande {k.tipo === 'DIRECAO' ? 'para a pessoa' : 'para o responsável'} pelo WhatsApp. Ele vale 15 dias.</p>}
      {est === 'ABERTO' && (
        <p className="dica">
          Link aberto até <b>{dataBR(a.expira_em)}</b>.{a.recado && <> Recado enviado: “{a.recado}”</>}
        </p>
      )}
      {est === 'VENCIDO' && <p className="dica">O prazo terminou em {dataBR(a.expira_em)} sem resposta.</p>}
      {est === 'ENVIADO' && <p className="dica">Enviada em {dataBR(a.enviado_em)} por {a.dados?.assinante_nome}. Confira antes de aprovar.</p>}
      {est === 'APROVADO' && <p className="dica">Aprovada em {dataBR(a.conferido_em)}{a.conferido_por && ` por ${a.conferido_por}`}.</p>}
      {est === 'PRESENCIAL' && <p className="dica">Marcada para resolver pessoalmente{a.obs && `: ${a.obs}`}.</p>}
      {erro && <p className="erro">{erro}</p>}

      <div className="bloco-form-bts">
        {est === 'ABERTO' && (
          <>
            <a className="btn-p" href={whatsapp(tel, texto)} target="_blank" rel="noreferrer">Enviar pelo WhatsApp</a>
            <button className="btn-g" onClick={copiar}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
          </>
        )}
        {est === 'ENVIADO' && <button className="btn-p" onClick={() => setVer('conferir')}>Conferir ficha</button>}
        {(!a || est === 'VENCIDO' || est === 'APROVADO' || est === 'PRESENCIAL') && (
          <button className={!a || est === 'VENCIDO' ? 'btn-p' : 'btn-g'} onClick={gerar} disabled={aguarde}>
            {!a ? 'Gerar link do formulário' : est === 'VENCIDO' ? 'Renovar por mais 15 dias' : 'Pedir atualização (novo link)'}
          </button>
        )}
        {f.aprovada && est !== 'ENVIADO' && <button className="btn-g" onClick={() => setVer('aprovada')}>Ver ficha aprovada</button>}
        {(est === 'ABERTO' || est === 'VENCIDO') && <button className="btn-g" onClick={() => setPresencial(true)}>Resolver presencialmente</button>}
      </div>

      {ver && (
        <ConferirModal
          crianca={k}
          ficha={ver === 'conferir' ? a : f.aprovada}
          anterior={ver === 'conferir' ? f.aprovada : null}
          conferir={ver === 'conferir'}
          onFechar={() => setVer(null)}
          onFeito={() => { setVer(null); carregar(); onMudou?.(); }}
        />
      )}
      {presencial && (
        <ObsModal
          titulo="Resolver presencialmente"
          texto="O link será fechado. Anote o combinado (opcional)."
          rotulo="Observação"
          obrigatorio={false}
          onFechar={() => setPresencial(false)}
          onSalvar={async (obs) => { await api.fichaPresencial(a.id, obs); setPresencial(false); carregar(); onMudou?.(); }}
        />
      )}
    </section>
  );
}

function useImagem(id) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let u;
    api.baixarAnexo(id).then((b) => { u = URL.createObjectURL(b); setUrl(u); }).catch(() => {});
    return () => u && URL.revokeObjectURL(u);
  }, [id]);
  return url;
}

function ConferirModal({ crianca: k, ficha, anterior, conferir, onFechar, onFeito }) {
  const d = { ...(ficha.dados || {}), tipo_ficha: k.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA' };
  const SECS = secoesDe(d);
  const antes = anterior?.dados || null;
  const foto = useImagem(ficha.foto_id || anterior?.foto_id);
  const ass = useImagem(ficha.assinatura_id);
  const [acao, setAcao] = useState(null); // 'devolver' | 'presencial'
  const [pdf, setPdf] = useState(false);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  const legal = responsavelLegal(d);

  const mudou = (c) => antes && mostrar(c, d) !== mostrar(c, antes);
  const qtdMudou = antes ? SECS.flatMap((s) => s.campos).filter((c) => c.k && mudou(c)).length + (antes.imagem !== d.imagem ? 1 : 0) : 0;

  async function aprovar() {
    setAguarde(true);
    setErro('');
    try {
      await api.aprovarFicha(ficha.id);
      onFeito();
    } catch (e) {
      setErro(e.message);
      setAguarde(false);
    }
  }

  return (
    <Modal titulo={conferir ? `Conferir ficha · ${k.nome}` : `Ficha aprovada · ${k.nome}`} onFechar={onFechar}>
      <div className="conf">
        {conferir && (
          <p className="dica">
            {antes ? (qtdMudou ? `${qtdMudou} informação(ões) mudaram desde a última ficha aprovada. Estão marcadas em laranja.` : 'Nada mudou desde a última ficha aprovada.') : (k.tipo === 'DIRECAO' ? 'Primeira ficha enviada. Confira tudo antes de aprovar: o nome, a data de nascimento e o celular vão para o cadastro.' : 'Primeira ficha enviada. Confira tudo antes de aprovar: o nome, a data de nascimento e os pais vão para o cadastro.')}
          </p>
        )}
        <div className="conf-foto">
          {foto ? <img src={foto} alt="Foto 3x4" /> : <span>Sem foto</span>}
          <div>
            <b>{d.nome}</b>
            <small>{[d.sexo, mostrar({ k: 'nascimento', t: 'date' }, d)].filter(Boolean).join(' · ')}</small>
            <small>{k.tipo === 'DIRECAO' ? `${d.funcao || 'Direção'}${d.celular ? ` · ${d.celular}` : ''}` : `Responsável legal: ${legal.nome} (${legal.parentesco})${legal.telefone ? ` · ${legal.telefone}` : ''}`}</small>
          </div>
        </div>

        {SECS.map((s) => (
          <div key={s.id} className="conf-secao">
            <h4>{s.titulo}</h4>
            <dl>
              {s.campos.filter((c) => c.k && visivel(c, d)).map((c) => {
                const v = mostrar(c, d);
                const m = mudou(c);
                return (
                  <div key={c.k} className={`${m ? 'mudou' : ''}${!v ? ' vazio' : ''}${c.t === 'sn' && d[c.k] === 'Sim' ? ' alerta' : ''}`}>
                    <dt>{c.l}</dt>
                    <dd>{v || '—'}{m && <small>antes: {mostrar(c, antes) || '—'}</small>}</dd>
                  </div>
                );
              })}
            </dl>
          </div>
        ))}

        <div className="conf-secao">
          <h4>Autorizações e assinatura</h4>
          <dl>
            <div><dt>Declaração da ficha de inscrição</dt><dd>{d.aceite_inscricao ? 'Confirmada' : 'Não'}</dd></div>
            <div><dt>Declaração da ficha médica</dt><dd>{d.aceite_medica ? 'Confirmada' : 'Não'}</dd></div>
            <div className={`${d.imagem === 'Não autorizo' ? 'alerta' : ''}${antes && antes.imagem !== d.imagem ? ' mudou' : ''}`}><dt>Uso de imagem</dt><dd>{d.imagem}{antes && antes.imagem !== d.imagem && <small>antes: {antes.imagem}</small>}</dd></div>
            <div><dt>Assinado por</dt><dd>{d.assinante_nome}{d.assinado_em && <small>{d.cidade}, {dataExtenso(d.assinado_em)}{ficha.enviado_info?.ip && ` · IP ${ficha.enviado_info.ip}`}</small>}</dd></div>
          </dl>
          {ass && <img className="conf-ass" src={ass} alt="Assinatura" />}
        </div>

        {erro && <p className="erro">{erro}</p>}
        <div className="acoes conf-acoes">
          <button className="btn-g" onClick={onFechar}>Fechar</button>
          <button className="btn-g" onClick={() => setPdf(true)}>PDF</button>
          {conferir && (
            <>
              <button className="btn-g" onClick={() => setAcao('presencial')}>Presencial</button>
              <button className="btn-g" onClick={() => setAcao('devolver')}>Devolver</button>
              <button className="btn-p" onClick={aprovar} disabled={aguarde}>{aguarde ? 'Aprovando…' : 'Aprovar'}</button>
            </>
          )}
        </div>
      </div>

      {acao === 'devolver' && (
        <ObsModal
          titulo="Devolver para o responsável"
          texto="O mesmo link volta a abrir, já preenchido, com o seu recado no topo. Depois mande o link de novo pelo WhatsApp."
          rotulo="O que precisa corrigir"
          dias
          onFechar={() => setAcao(null)}
          onSalvar={async (recado, dias) => { await api.devolverFicha(ficha.id, recado, dias); onFeito(); }}
        />
      )}
      {acao === 'presencial' && (
        <ObsModal
          titulo="Resolver presencialmente"
          texto="A ficha fica fechada para o responsável. Anote o que precisa ser resolvido."
          rotulo="Observação"
          obrigatorio={false}
          onFechar={() => setAcao(null)}
          onSalvar={async (obs) => { await api.fichaPresencial(ficha.id, obs); onFeito(); }}
        />
      )}
      {pdf && (
        <PdfModal
          titulo="Ficha em PDF"
          nome={nomeArquivo(`${d.nome} - Ficha ${d.tipo_ficha === 'DIRECAO' ? 'da direção' : 'do aventureiro'}`)}
          gerar={async () => pdfFicha({ dados: d, foto: foto && (await paraDataUrl(foto)), assinatura: ass && (await paraDataUrl(ass)) })}
          onFechar={() => setPdf(false)}
        />
      )}
    </Modal>
  );
}

async function paraDataUrl(url) {
  const b = await (await fetch(url)).blob();
  return new Promise((ok) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.readAsDataURL(b);
  });
}

function ObsModal({ titulo, texto, rotulo, obrigatorio = true, dias, onSalvar, onFechar }) {
  const [v, setV] = useState('');
  const [n, setN] = useState(15);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    if (obrigatorio && !v.trim()) return setErro('Escreva o recado.');
    setAguarde(true);
    try {
      await onSalvar(v.trim(), n);
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }
  return (
    <Modal titulo={titulo} onFechar={onFechar}>
      <form className="form" onSubmit={enviar}>
        <p className="dica">{texto}</p>
        <label>{rotulo}<textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} autoFocus /></label>
        {dias && <label>Prazo (dias)<input type="number" min="1" max="60" value={n} onChange={(e) => setN(Number(e.target.value))} /></label>}
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Confirmar'}</button>
        </div>
      </form>
    </Modal>
  );
}
