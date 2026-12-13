import { useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { reais, dataBR, situacao, nomeCobranca, visivel } from '../util.js';
import { semAcento } from '../datas.js';
import Modal from '../components/Modal.jsx';
import BaixaModal from '../components/BaixaModal.jsx';
import AnexoModal from '../components/AnexoModal.jsx';
import TextoModal from '../components/TextoModal.jsx';

// "João Souza e Maria Souza"
const nomesResp = (r) => [r.responsavel ?? r.nome, r.responsavel2 ?? r.nome2].filter(Boolean).join(' e ');
const telsResp = (k) => [k.telefone, k.telefone2].filter(Boolean).join(' / ');

export default function Criancas({ ano, usuario }) {
  const podeEditar = api.temSetor(usuario, 'secretaria');
  const [lista, setLista] = useState([]);
  const [busca, setBusca] = useState('');
  const [verInativos, setVerInativos] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [editar, setEditar] = useState(null); // {} nova | criança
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
    return lista.filter((k) => (verInativos || k.ativo) && (!q || semAcento(`${k.nome} ${nomesResp(k)}`).includes(q)));
  }, [lista, busca, verInativos]);

  const familias = new Set(lista.filter((k) => k.ativo).map((k) => k.responsavel_id)).size;

  return (
    <main className="w pagina">
      <div className="cab">
        <div>
          <h2>Crianças</h2>
          <p className="sub2">{lista.filter((k) => k.ativo).length} ativas · {familias} famílias</p>
        </div>
        {podeEditar && <button className="btn-novo" onClick={() => setEditar({})}>+ Nova criança</button>}
      </div>
      <div className="filtros">
        <input type="search" placeholder="Buscar criança ou responsável…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <label className="chk"><input type="checkbox" checked={verInativos} onChange={(e) => setVerInativos(e.target.checked)} /> Mostrar desligadas</label>
      </div>

      {carregando && <p className="vazio">Carregando…</p>}
      {erro && <p className="erro">{erro}</p>}
      {!carregando && !filtrada.length && <p className="vazio">Nenhuma criança cadastrada{busca && ' com esse nome'}.</p>}

      <div className="itens">
        {filtrada.map((k) => {
          const atraso = k.devido_ate_hoje - k.pago;
          return (
            <button key={k.id} className={`item${k.ativo ? '' : ' inativo'}`} onClick={() => setFicha(k)}>
              <span className="n">
                {k.nome}
                <small>{nomesResp(k)}{telsResp(k) && ` · ${telsResp(k)}`}</small>
              </span>
              {!k.ativo ? <span className="pill cancelada">Desligada</span>
                : atraso > 0 ? <span className="pill atrasada">Deve {reais(atraso)}</span>
                : <span className="pill paga">Em dia</span>}
            </button>
          );
        })}
      </div>

      {editar && (
        <CriancaModal
          ano={ano}
          crianca={editar}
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

function CriancaModal({ ano, crianca, onSalvo, onFechar }) {
  const novo = !crianca.id;
  const [resps, setResps] = useState([]);
  const [f, setF] = useState({
    nome: crianca.nome || '',
    nascimento: crianca.nascimento || '',
    responsavel_id: crianca.responsavel_id || '',
    responsavel: crianca.responsavel || '',
    telefone: crianca.telefone || '',
    responsavel2: crianca.responsavel2 || '',
    telefone2: crianca.telefone2 || '',
    ativo: crianca.ativo !== false,
  });
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  useEffect(() => { api.listarResponsaveis().then(setResps).catch(() => {}); }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  function escolherResp(e) {
    const id = e.target.value;
    const r = resps.find((x) => String(x.id) === id);
    setF({
      ...f,
      responsavel_id: id,
      responsavel: r ? r.nome : '',
      telefone: r ? r.telefone || '' : '',
      responsavel2: r ? r.nome2 || '' : '',
      telefone2: r ? r.telefone2 || '' : '',
    });
  }

  async function enviar(e) {
    e.preventDefault();
    setAguarde(true);
    setErro('');
    const dados = { ...f, ano, responsavel_id: f.responsavel_id ? Number(f.responsavel_id) : null };
    try {
      if (novo) await api.criarCrianca(dados);
      else await api.salvarCrianca(crianca.id, dados);
      onSalvo();
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }

  return (
    <Modal titulo={novo ? 'Nova criança' : 'Editar cadastro'} onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>Nome da criança<input value={f.nome} onChange={set('nome')} required autoFocus /></label>
        <label>Data de nascimento (opcional)<input type="date" value={f.nascimento} onChange={set('nascimento')} /></label>
        <label>
          Pai / responsável
          <select value={f.responsavel_id} onChange={escolherResp}>
            <option value="">+ Novo responsável</option>
            {resps.map((r) => <option key={r.id} value={r.id}>{nomesResp(r)}</option>)}
          </select>
        </label>
        <p className="dica">Irmãos: escolha o mesmo responsável. O desconto de irmão vale do 2º filho em diante.</p>
        <div className="dois">
          <label>1º responsável<input value={f.responsavel} onChange={set('responsavel')} placeholder="Ex.: pai" required /></label>
          <label>Telefone / WhatsApp<input type="tel" value={f.telefone} onChange={set('telefone')} /></label>
        </div>
        <div className="dois">
          <label>2º responsável (opcional)<input value={f.responsavel2} onChange={set('responsavel2')} placeholder="Ex.: mãe" /></label>
          <label>Telefone / WhatsApp<input type="tel" value={f.telefone2} onChange={set('telefone2')} disabled={!f.responsavel2.trim()} /></label>
        </div>
        {f.responsavel_id && <p className="dica">Os responsáveis valem para todos os irmãos desta família.</p>}
        {!novo && (
          <label className="chk">
            <input type="checkbox" checked={f.ativo} onChange={set('ativo')} /> Ativa no clube
          </label>
        )}
        {!novo && !f.ativo && crianca.ativo && (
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

  async function carregar() {
    try {
      setCobs((await api.listarCobrancas(ano, { crianca_id: k.id })).filter(visivel));
    } catch (e) {
      setErro(e.message);
    }
  }
  useEffect(() => { carregar(); }, [k.id]);

  const ativas = (cobs || []).filter((c) => !c.cancelada);
  const total = ativas.reduce((s, c) => s + c.valor, 0);
  const pago = ativas.reduce((s, c) => s + c.pago, 0);

  return (
    <Modal titulo={k.nome} onFechar={onFechar}>
      <p className="resumo-modal">
        Responsável: <b>{k.responsavel}</b>{k.telefone && ` · ${k.telefone}`}
        {k.responsavel2 && <><br />Responsável: <b>{k.responsavel2}</b>{k.telefone2 && ` · ${k.telefone2}`}</>}
        {k.nascimento && <><br />Nascimento: {dataBR(k.nascimento)}</>}
      </p>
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
        <button className="btn-p" onClick={onFechar}>Fechar</button>
      </div>

      {baixa && <BaixaModal cobranca={{ ...baixa, crianca: k.nome }} onFechar={() => setBaixa(null)} onFeito={() => { setBaixa(null); carregar(); }} />}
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
