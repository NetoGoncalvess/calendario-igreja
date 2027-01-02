import { useEffect, useMemo, useState } from 'react';
import * as api from '../api.js';
import { reais, situacao, dataBR, visivel } from '../util.js';
import { MESES, semAcento } from '../datas.js';
import BaixaModal from '../components/BaixaModal.jsx';
import AnexoModal from '../components/AnexoModal.jsx';
import ExtratoModal from '../components/ExtratoModal.jsx';

const FILTRO_SIT = [['', 'Todas'], ['devendo', 'Aberto'], ['paga', 'Pagas']];

export default function Mensalidades({ ano, usuario }) {
  const [extrato, setExtrato] = useState(null); // pessoa aberta no extrato
  async function abrirExtrato(id) {
    try {
      const pessoa = (await api.listarCriancas(ano)).find((k) => k.id === id);
      if (pessoa) setExtrato(pessoa);
    } catch { /* sem conexão: ignora */ }
  }
  const podeBaixa = api.temSetor(usuario, 'tesouraria');
  const mesAtual = new Date().getFullYear() === ano ? new Date().getMonth() + 1 : 2;
  // mês (3–11), 'INSCRICAO' ou 'AVENTURI'
  const [ref, setRef] = useState(mesAtual <= 2 ? 'INSCRICAO' : String(Math.min(11, mesAtual)));
  const [sit, setSit] = useState('');
  const [busca, setBusca] = useState('');
  const [cobs, setCobs] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [baixa, setBaixa] = useState(null);
  const [anexo, setAnexo] = useState(null);

  async function carregar() {
    setCarregando(true);
    try {
      const filtros = isNaN(ref) ? { tipo: ref } : { tipo: 'MENSALIDADE', mes: ref };
      setCobs((await api.listarCobrancas(ano, filtros)).filter(visivel));
      setErro('');
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }
  useEffect(() => { carregar(); }, [ano, ref]);

  const ativas = cobs.filter((c) => !c.cancelada);
  const total = ativas.reduce((s, c) => s + c.valor, 0);
  const recebido = ativas.reduce((s, c) => s + c.pago, 0);
  const pagas = ativas.filter((c) => c.pago >= c.valor).length;

  const lista = useMemo(() => {
    const q = semAcento(busca.trim());
    return cobs.filter((c) => {
      if (q && !semAcento(`${c.crianca} ${c.responsavel}`).includes(q)) return false;
      if (sit === 'paga') return !c.cancelada && c.pago >= c.valor;
      if (sit === 'devendo') return !c.cancelada && c.pago < c.valor;
      return true;
    });
  }, [cobs, busca, sit]);

  return (
    <main className="w pagina">
      <div className="cab">
        <div>
          <h2>Inscrição, mensalidades e AVENTURI</h2>
          <p className="sub2">Baixa só com comprovante anexado · clique no nome para ver o extrato</p>
        </div>
      </div>

      <div className="chips">
        <button aria-pressed={ref === 'INSCRICAO'} onClick={() => setRef('INSCRICAO')}>Inscrição (fev)</button>
        {[3, 4, 5, 6, 7, 8, 9, 10, 11].map((m) => (
          <button key={m} aria-pressed={ref === String(m)} onClick={() => setRef(String(m))}>{MESES[m - 1].slice(0, 3)}</button>
        ))}
        <button aria-pressed={ref === 'AVENTURI'} onClick={() => setRef('AVENTURI')}>AVENTURI</button>
      </div>

      <div className="cards">
        <div><small>Total</small><b>{reais(total)}</b></div>
        <div><small>Recebido</small><b className="ok">{reais(recebido)}</b></div>
        <div><small>Falta receber</small><b className={total - recebido > 0 ? 'ruim' : ''}>{reais(total - recebido)}</b></div>
        <div><small>Pagas</small><b>{pagas} de {ativas.length}</b></div>
      </div>

      <div className="filtros">
        <input type="search" placeholder="Buscar criança ou responsável…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <div className="seg seg-claro">
          {FILTRO_SIT.map(([k, n]) => <button key={k} aria-pressed={sit === k} onClick={() => setSit(k)}>{n}</button>)}
        </div>
      </div>

      {carregando && !cobs.length && <p className="vazio">Carregando…</p>}
      {erro && <p className="erro">{erro}</p>}
      {!carregando && !cobs.length && (
        <p className="vazio">Nenhuma cobrança para {ref === 'AVENTURI' ? 'o AVENTURI' : ref === 'INSCRICAO' ? 'a inscrição' : MESES[ref - 1]}. Defina os valores em Configuração e gere as cobranças.</p>
      )}

      <div className="itens">
        {lista.map((c) => {
          const s = situacao(c);
          const ultimo = c.pagamentos.filter((p) => !p.cancelado).at(-1);
          return (
            <div key={c.id} className="item item-cob">
              <button className="n n-link" onClick={(e) => { e.currentTarget.blur(); abrirExtrato(c.crianca_id); }} title="Ver extrato">
                {c.crianca}
                <small>
                  {c.responsavel} · {reais(c.valor)}
                  {c.vencimento && ` · vence ${dataBR(c.vencimento)}`}
                </small>
              </button>
              <span className="item-dir">
                <span className={`pill ${s.k}`}>{s.t}</span>
                {ultimo && <button className="link" onClick={() => setAnexo(ultimo.anexo_id)}>Comprovante</button>}
                {podeBaixa && !c.cancelada && c.pago < c.valor && (
                  <button className="btn-baixa" onClick={() => setBaixa(c)}>Dar baixa</button>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {baixa && (
        <BaixaModal cobranca={baixa} onFechar={() => setBaixa(null)} onFeito={() => { setBaixa(null); carregar(); }} />
      )}
      {anexo && <AnexoModal id={anexo} onFechar={() => setAnexo(null)} />}
      {extrato && <ExtratoModal ano={ano} usuario={usuario} pessoa={extrato} onFechar={() => { setExtrato(null); carregar(); }} />}
    </main>
  );
}

