import { useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { reais, dataBR, situacao, nomeCobranca, visivel } from '../util.js';
import { semAcento } from '../datas.js';
import PdfModal from '../components/PdfModal.jsx';
import { pdfExtrato, nomeArquivo } from '../pdf.js';
import Modal from '../components/Modal.jsx';
import Trilha from '../components/Trilha.jsx';
import FormularioBloco, { ESTADO_FICHA } from '../components/FormularioBloco.jsx';
import BaixaModal from '../components/BaixaModal.jsx';
import AnexoModal from '../components/AnexoModal.jsx';
import TextoModal from '../components/TextoModal.jsx';

// "João Souza e Maria Souza"
const nomesResp = (r) => [r.responsavel ?? r.nome, r.responsavel2 ?? r.nome2].filter(Boolean).join(' e ');
const telsResp = (k) => [k.telefone, k.telefone2].filter(Boolean).join(' / ');

const TIPOS = [['', 'Todos'], ['CRIANCA', 'Crianças'], ['DIRECAO', 'Direção']];
const linhaContato = (k) =>
  k.tipo === 'DIRECAO'
    ? ['Direção', k.telefone].filter(Boolean).join(' · ')
    : [nomesResp(k), telsResp(k)].filter(Boolean).join(' · ');

export default function Criancas({ ano, usuario }) {
  const podeEditar = api.temSetor(usuario, 'secretaria');
  const [lista, setLista] = useState([]);
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState('');
  const [verInativos, setVerInativos] = useState(false);
  const [fichaF, setFichaF] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [editar, setEditar] = useState(null); // {} novo | cadastro
  const [ficha, setFicha] = useState(null);

  async function carregar() {
    try {
      setLista(await api.listarCriancas(ano));
      setErro('');
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); }, [ano]);

  const filtrada = useMemo(() => {
    const q = semAcento(busca.trim());
    return lista.filter((k) =>
      (verInativos || k.ativo) && (!tipo || k.tipo === tipo) &&
      (!fichaF || (k.tipo !== 'DIRECAO' && (fichaF === 'SEM' ? !k.ficha_estado : k.ficha_estado === fichaF))) &&
      (!q || semAcento(`${k.nome} ${nomesResp(k)}`).includes(q)));
  }, [lista, busca, tipo, verInativos, fichaF]);

  const ativos = lista.filter((k) => k.ativo);
  const criancas = ativos.filter((k) => k.tipo !== 'DIRECAO');
  const familias = new Set(criancas.map((k) => k.responsavel_id)).size;
  const conferir = criancas.filter((k) => k.ficha_estado === 'ENVIADO').length;

  return (
    <main className="w pagina">
      <div className="cab">
        <div>
          <h2>Cadastro</h2>
          <p className="sub2">{criancas.length} crianças · {familias} famílias · {ativos.length - criancas.length} da direção</p>
        </div>
<div className="cab-bts">{podeEditar && conferir > 0 && <button className="aviso-conf" onClick={() => setFichaF('ENVIADO')}>{conferir} ficha{conferir > 1 ? 's' : ''} para conferir</button>}
                {podeEditar && <button className="btn-novo" onClick={() => setEditar({ tipo: tipo || 'CRIANCA' })}>+ Novo cadastro</button>}</div>
      </div>
      <div className="filtros">
        <input type="search" placeholder="Buscar nome, pai ou mãe…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="seg seg-claro">
          {TIPOS.map(([k, n]) => <button key={k} aria-pressed={tipo === k} onClick={() => setTipo(k)}>{n}</button>)}
        </div>
        {podeEditar && (
          <select className="sel-ficha" value={fichaF} onChange={(e) => setFichaF(e.target.value)} aria-label="Filtrar pela ficha">
            <option value="">Ficha: todas</option>
            <option value="ENVIADO">Para conferir</option>
            <option value="ABERTO">Com o responsável</option>
            <option value="VENCIDO">Prazo vencido</option>
            <option value="SEM">Sem formulário</option>
            <option value="APROVADO">Aprovadas</option>
            <option value="PRESENCIAL">Resolver presencial</option>
          </select>
        )}
        <label className="chk"><input type="checkbox" checked={verInativos} onChange={(e) => setVerInativos(e.target.checked)} /> Mostrar desligados</label>
      </div>

      {carregando && <p className="vazio">Carregando…</p>}
      {erro && <p className="erro">{erro}</p>}
      {!carregando && !filtrada.length && <p className="vazio">Ninguém cadastrado{busca && ' com esse nome'}.</p>}

      <div className="itens">
        {filtrada.map((k) => {
          const atraso = k.devido_ate_hoje - k.pago;
          return (
            <button key={k.id} className={`item${k.ativo ? '' : ' inativo'}`} onClick={() => setFicha(k)}>
              <span className="n">
                {k.nome}
                <small>{linhaContato(k)}</small>
                {podeEditar && k.tipo !== 'DIRECAO' && k.ativo && (
                  <small className={`ficha-st ${k.ficha_estado || 'SEM'}`}>
                    <Trilha pct={k.ficha_pct || 0} estado={`· ${k.ficha_estado ? ESTADO_FICHA[k.ficha_estado][0].replace('Ficha aprovada', 'Aprovada') : 'Ficha não enviada'}`} />
                  </small>
                )}
              </span>
              {!k.ativo ? <span className="pill cancelada">Desligado</span>
                : atraso > 0 ? <span className="pill atrasada">Deve {reais(atraso)}</span>
                : <span className="pill paga">Em dia</span>}
            </button>
          );
        })}
      </div>

      {editar && (
        <CadastroModal
          ano={ano}
          pessoa={editar}
          onFechar={() => setEditar(null)}
          onSalvo={() => { setEditar(null); carregar(); }}
        />
      )}
      {ficha && (
        <Ficha
          ano={ano}
          usuario={usuario}
          crianca={ficha}
          onEditar={podeEditar ? () => { setEditar(ficha); setFicha(null); } : null}
          onFechar={() => { setFicha(null); carregar(); }}
        />
      )}
    </main>
  );
}

function CadastroModal({ ano, pessoa, onSalvo, onFechar }) {
  const novo = !pessoa.id;
  const [tipo, setTipo] = useState(pessoa.tipo === 'DIRECAO' ? 'DIRECAO' : 'CRIANCA');
  const [f, setF] = useState({
    nome: pessoa.nome || '',
    nascimento: pessoa.nascimento || '',
    telefone_proprio: pessoa.tipo === 'DIRECAO' ? pessoa.telefone || '' : '',
    responsavel_id: pessoa.responsavel_id || null,
    responsavel: pessoa.tipo === 'DIRECAO' ? '' : pessoa.responsavel || '',
    telefone: pessoa.tipo === 'DIRECAO' ? '' : pessoa.telefone || '',
    responsavel2: pessoa.responsavel2 || '',
    telefone2: pessoa.telefone2 || '',
    ativo: pessoa.ativo !== false,
  });
  // "Já tem filho no AVT": só então aparece a busca das famílias cadastradas
  const [temFilho, setTemFilho] = useState(!!pessoa.responsavel_id && novo);
  const [familias, setFamilias] = useState(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);

  useEffect(() => {
    if (temFilho && !familias) api.listarResponsaveis().then(setFamilias).catch(() => setFamilias([]));
  }, [temFilho]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  function escolher(r) {
    setF({ ...f, responsavel_id: r.id, responsavel: r.nome, telefone: r.telefone || '', responsavel2: r.nome2 || '', telefone2: r.telefone2 || '' });
    setBusca('');
  }
  function limparFamilia() {
    setF({ ...f, responsavel_id: null, responsavel: '', telefone: '', responsavel2: '', telefone2: '' });
  }
  function marcarTemFilho(v) {
    setTemFilho(v);
    if (!v) limparFamilia();
  }

  const achadas = useMemo(() => {
    const q = semAcento(busca.trim());
    if (!familias || q.length < 2) return [];
    return familias.filter((r) => semAcento(`${r.nome} ${r.nome2 || ''} ${r.filhos}`).includes(q)).slice(0, 8);
  }, [familias, busca]);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    if (tipo === 'CRIANCA' && temFilho && !f.responsavel_id) return setErro('Pesquise e escolha a família, ou desmarque "Já tem filho no AVT".');
    setAguarde(true);
    const dados = tipo === 'DIRECAO'
      ? { tipo, nome: f.nome, nascimento: f.nascimento, telefone: f.telefone_proprio, ativo: f.ativo, ano }
      : { ...f, tipo, ano, responsavel_id: f.responsavel_id || null };
    try {
      if (novo) await api.criarCrianca(dados);
      else await api.salvarCrianca(pessoa.id, dados);
      onSalvo();
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }

  const familiaEscolhida = tipo === 'CRIANCA' && f.responsavel_id;

  return (
    <Modal titulo={novo ? 'Novo cadastro' : 'Editar cadastro'} onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <div className="seg seg-claro seg-cheio" role="group" aria-label="Tipo de cadastro">
          <button type="button" aria-pressed={tipo === 'CRIANCA'} onClick={() => setTipo('CRIANCA')}>Criança</button>
          <button type="button" aria-pressed={tipo === 'DIRECAO'} onClick={() => setTipo('DIRECAO')}>Direção</button>
        </div>

        <label>{tipo === 'DIRECAO' ? 'Nome' : 'Nome da criança'}<input value={f.nome} onChange={set('nome')} required autoFocus /></label>

        {tipo === 'DIRECAO' ? (
          <div className="dois">
            <label>Telefone / WhatsApp<input type="tel" value={f.telefone_proprio} onChange={set('telefone_proprio')} /></label>
            <label>Nascimento (opcional)<input type="date" value={f.nascimento} onChange={set('nascimento')} /></label>
          </div>
        ) : (
          <>
            <label>Data de nascimento (opcional)<input type="date" value={f.nascimento} onChange={set('nascimento')} /></label>

            {novo && (
              <label className="chk caixa-irmao">
                <input type="checkbox" checked={temFilho} onChange={(e) => marcarTemFilho(e.target.checked)} />
                <span>Já tem filho no AVT <small>(irmão — ganha o desconto de irmão)</small></span>
              </label>
            )}

            {temFilho && !familiaEscolhida && (
              <div className="busca-familia">
                <input type="search" placeholder="Digite o nome do pai, da mãe ou do irmão…" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus />
                {busca.trim().length >= 2 && (
                  <div className="achadas">
                    {!familias && <p className="dica">Carregando…</p>}
                    {familias && !achadas.length && <p className="dica">Nenhuma família encontrada.</p>}
                    {achadas.map((r) => (
                      <button type="button" key={r.id} className="achada" onClick={() => escolher(r)}>
                        <b>{nomesResp(r)}</b>
                        <small>{r.filhos ? `Filhos: ${r.filhos}` : 'Sem filhos ativos'}</small>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {familiaEscolhida && temFilho && (
              <div className="familia-ok">
                <span><b>{nomesResp(f)}</b><small>Família escolhida · os dados abaixo valem para os irmãos</small></span>
                {novo && <button type="button" className="link" onClick={limparFamilia}>Trocar</button>}
              </div>
            )}

            {(!temFilho || familiaEscolhida) && (
              <>
                <div className="dois">
                  <label>Pai / 1º responsável<input value={f.responsavel} onChange={set('responsavel')} required /></label>
                  <label>Telefone / WhatsApp<input type="tel" value={f.telefone} onChange={set('telefone')} /></label>
                </div>
                <div className="dois">
                  <label>Mãe / 2º responsável (opcional)<input value={f.responsavel2} onChange={set('responsavel2')} /></label>
                  <label>Telefone / WhatsApp<input type="tel" value={f.telefone2} onChange={set('telefone2')} disabled={!f.responsavel2.trim()} /></label>
                </div>
              </>
            )}
          </>
        )}

        {!novo && (
          <label className="chk"><input type="checkbox" checked={f.ativo} onChange={set('ativo')} /> Ativo no clube</label>
        )}
        {!novo && !f.ativo && pessoa.ativo && (
          <p className="dica">Ao desligar, as cobranças que ainda vão vencer e não foram pagas serão canceladas.</p>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}

// Ficha: dados + mensalidades/AVENTURI com baixa e comprovantes
function Ficha({ ano, usuario, crianca: k, onEditar, onFechar }) {
  const podeBaixa = api.temSetor(usuario, 'tesouraria');
  const [cobs, setCobs] = useState(null);
  const [erro, setErro] = useState('');
  const [baixa, setBaixa] = useState(null);
  const [anexo, setAnexo] = useState(null);
  const [cancelar, setCancelar] = useState(null); // pagamento
  const [pdf, setPdf] = useState(false);

  async function carregar() {
    try {
      // Ordem: Inscrição, AVENTURI e depois as mensalidades (mês a mês)
      const ordem = { INSCRICAO: 0, AVENTURI: 1, MENSALIDADE: 2 };
      setCobs((await api.listarCobrancas(ano, { crianca_id: k.id })).filter(visivel)
        .sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || (a.mes || 0) - (b.mes || 0) || a.id - b.id));
    } catch (e) {
      setErro(e.message);
    }
  }
  useEffect(() => { carregar(); }, [k.id]);

  const ativas = (cobs || []).filter((c) => !c.cancelada);
  const total = ativas.reduce((s, c) => s + c.valor, 0);
  const pago = ativas.reduce((s, c) => s + c.pago, 0);

  return (
    <Modal titulo={k.nome} onFechar={onFechar} largo>
      <div className="ficha-topo">
      <p className="resumo-modal">
        {k.tipo === 'DIRECAO' ? <>Direção{k.telefone && ` · ${k.telefone}`}</> : <>Responsável: <b>{k.responsavel}</b>{k.telefone && ` · ${k.telefone}`}</>}
        {k.responsavel2 && <><br />Responsável: <b>{k.responsavel2}</b>{k.telefone2 && ` · ${k.telefone2}`}</>}
        {k.nascimento && <><br />Nascimento: {dataBR(k.nascimento)}</>}
      </p>
      {k.tipo !== 'DIRECAO' && k.ativo && api.temSetor(usuario, 'secretaria') && <FormularioBloco crianca={k} />}
      </div>
      {cobs && (
        <div className="mini-cards">
          <div><small>Total {ano}</small><b>{reais(total)}</b></div>
          <div><small>Pago</small><b className="ok">{reais(pago)}</b></div>
          <div><small>Falta</small><b className={total - pago > 0 ? 'ruim' : ''}>{reais(total - pago)}</b></div>
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
      {!cobs && !erro && <p className="vazio">Carregando…</p>}
      {cobs && !cobs.length && <p className="vazio">Nenhuma cobrança. Confira os valores na aba Configuração.</p>}
      <div className="cobs">
        {(cobs || []).map((c) => {
          const s = situacao(c);
          return (
            <div key={c.id} className={`cob ${s.k}`}>
              <div className="cob-linha">
                <span className="n">
                  {nomeCobranca(c)}
                  <small>
                    {reais(c.valor)}{c.desconto > 0 && ` (desconto irmão ${reais(c.desconto)})`}
                    {c.vencimento && ` · vence ${dataBR(c.vencimento)}`}
                  </small>
                </span>
                <span className={`pill ${s.k}`}>{s.t}</span>
              </div>
              {c.pagamentos.map((p) => (
                <div key={p.id} className={`pag${p.cancelado ? ' cancelado' : ''}`}>
                  <span>
                    {dataBR(p.data)} · {reais(p.valor)} · {p.forma}{p.por && ` · baixa por ${p.por}`}
                    {p.cancelado && <em> · cancelado: {p.cancel_motivo}</em>}
                  </span>
                  <span className="pag-acoes">
                    <button className="link" onClick={() => setAnexo(p.anexo_id)}>Comprovante</button>
                    {podeBaixa && !p.cancelado && <button className="link x" onClick={() => setCancelar(p)}>Cancelar</button>}
                  </span>
                </div>
              ))}
              {podeBaixa && !c.cancelada && c.pago < c.valor && (
                <button className="btn-baixa" onClick={() => setBaixa(c)}>Dar baixa</button>
              )}
              {c.cancelada && c.cancel_motivo && <p className="dica">{c.cancel_motivo}</p>}
            </div>
          );
        })}
      </div>
      <div className="acoes">
        {onEditar && <button className="btn-g" onClick={onEditar}>Editar cadastro</button>}
        {cobs && cobs.length > 0 && <button className="btn-g" onClick={() => setPdf(true)}>PDF do extrato</button>}
        <button className="btn-p" onClick={onFechar}>Fechar</button>
      </div>

      {baixa && <BaixaModal cobranca={{ ...baixa, crianca: k.nome }} onFechar={() => setBaixa(null)} onFeito={() => { setBaixa(null); carregar(); }} />}
      {pdf && (
        <PdfModal
          titulo="Extrato em PDF"
          nome={nomeArquivo(`Extrato ${ano} ${k.nome}`)}
          gerar={() => pdfExtrato({ ano, pessoa: k, cobrancas: cobs })}
          onFechar={() => setPdf(false)}
        />
      )}
      {anexo && <AnexoModal id={anexo} onFechar={() => setAnexo(null)} />}
      {cancelar && (
        <TextoModal
          titulo="Cancelar pagamento"
          rotulo={`Motivo (o pagamento de ${reais(cancelar.valor)} fica no histórico como cancelado)`}
          obrigatorio
          botao="Cancelar pagamento"
          onSalvar={async (m) => { await api.cancelarPagamento(cancelar.id, m); setCancelar(null); carregar(); }}
          onFechar={() => setCancelar(null)}
        />
      )}
    </Modal>
  );
}
