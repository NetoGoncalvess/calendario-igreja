import { useEffect, useState } from 'react';
import * as api from '../api.js';
import { reais, dataBR, situacao, nomeCobranca, visivel } from '../util.js';
import PdfModal from './PdfModal.jsx';
import { pdfExtrato, nomeArquivo } from '../pdf.js';
import Modal from './Modal.jsx';
import BaixaModal from './BaixaModal.jsx';
import AnexoModal from './AnexoModal.jsx';
import TextoModal from './TextoModal.jsx';

// Extrato financeiro de uma pessoa (criança ou direção): totais, cobranças, baixa e PDF.
export default function ExtratoModal({ ano, usuario, pessoa: k, onFechar }) {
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
    <Modal titulo={`${k.nome} · Extrato ${ano}`} onFechar={onFechar} largo>
      <p className="resumo-modal">
        {k.tipo === 'DIRECAO' ? <>Direção{k.telefone && ` · ${k.telefone}`}</> : <>Responsável: <b>{k.responsavel}</b>{k.telefone && ` · ${k.telefone}`}</>}
        {k.responsavel2 && <><br />Responsável: <b>{k.responsavel2}</b>{k.telefone2 && ` · ${k.telefone2}`}</>}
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
        {cobs && cobs.length > 0 && <button className="btn-g" onClick={() => setPdf(true)}>PDF do extrato</button>}
        <button className="btn-p" onClick={onFechar}>Fechar</button>
      </div>

      {baixa && <BaixaModal cobranca={{ ...baixa, crianca: k.nome }} onFechar={() => setBaixa(null)} onFeito={() => { setBaixa(null); carregar(); }} />}
      {pdf && (
        <PdfModal
          titulo="Extrato em PDF"
          nome={nomeArquivo(`${k.nome} - Extrato ${ano}`)}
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
