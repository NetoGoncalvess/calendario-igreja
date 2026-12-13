import { useEffect, useState } from 'react';
import * as api from '../api.js';
import { reais, paraCentavos, paraCampo, hoje, dataBR, enviarArquivo } from '../util.js';
import { MESES } from '../datas.js';
import Modal from '../components/Modal.jsx';
import AnexoModal from '../components/AnexoModal.jsx';
import TextoModal from '../components/TextoModal.jsx';

export default function Caixa({ usuario }) {
  const podeLancar = api.temSetor(usuario, 'caixa');
  // O caixa segue a data real (não o ano do calendário)
  const anoHoje = new Date().getFullYear();
  const [ano, setAno] = useState(anoHoje);
  const [mes, setMes] = useState(String(new Date().getMonth() + 1));
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [modal, setModal] = useState(null); // {tipo:'entrada'|'saida'|'prestar'|'cancelar'|'anexo', item}

  async function carregar() {
    try {
      setDados(await api.lerCaixa(ano, mes || null));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }
  useEffect(() => { carregar(); }, [ano, mes]);

  const fechar = () => setModal(null);
  const feito = () => { setModal(null); carregar(); };

  if (!dados) return <main className="w pagina">{erro ? <p className="erro">{erro}</p> : <p className="vazio">Carregando…</p>}</main>;

  const { resumo, lancamentos, pagamentos, abertas } = dados;

  // Extrato do período: lançamentos + mensalidades recebidas
  const extrato = [
    ...lancamentos.map((l) => ({ ...l, chave: `c${l.id}` })),
    ...pagamentos.map((p) => ({
      chave: `p${p.id}`, origem: 'mensalidade', tipo: 'ENTRADA', status: 'FINALIZADA', data: p.data, valor: p.valor,
      descricao: `${p.tipo === 'AVENTURI' ? 'AVENTURI' : `Mensalidade ${MESES[p.mes - 1]}`} · ${p.crianca}`,
      anexo_id: p.anexo_id, por: p.por, forma: p.forma,
    })),
  ].sort((a, b) => b.data.localeCompare(a.data));

  const entradasPeriodo = extrato.filter((x) => x.tipo === 'ENTRADA' && x.status !== 'CANCELADA').reduce((s, x) => s + x.valor, 0);
  const saidasPeriodo = extrato.filter((x) => x.tipo === 'SAIDA' && x.status !== 'CANCELADA')
    .reduce((s, x) => s + (x.status === 'FINALIZADA' ? x.valor_gasto : x.valor), 0);

  return (
    <main className="w pagina">
      <div className="cab">
        <div>
          <h2>Caixa do clube</h2>
          <p className="sub2">Saída só fica finalizada com o comprovante da compra</p>
        </div>
        {podeLancar && (
          <div className="botoes">
            <button className="btn-entrada" onClick={() => setModal({ tipo: 'entrada' })}>+ Entrada</button>
            <button className="btn-novo" onClick={() => setModal({ tipo: 'saida' })}>− Saída</button>
          </div>
        )}
      </div>

      <div className="cards">
        <div className="destaque"><small>Saldo em caixa</small><b>{reais(resumo.saldo)}</b></div>
        <div><small>Com pessoas (sem comprovante)</small><b className={resumo.com_pessoas ? 'alerta' : ''}>{reais(resumo.com_pessoas)}</b><small>{resumo.qtd_abertas} em aberto</small></div>
        <div><small>Entradas {mes ? `${MESES[mes - 1].toLowerCase()}/${ano}` : ano}</small><b className="ok">{reais(entradasPeriodo)}</b></div>
        <div><small>Saídas {mes ? `${MESES[mes - 1].toLowerCase()}/${ano}` : ano}</small><b className="ruim">{reais(saidasPeriodo)}</b></div>
      </div>

      {abertas.length > 0 && (
        <section className="bloco alerta-bloco">
          <h3>Aguardando comprovante</h3>
          {abertas.map((l) => (
            <div key={l.id} className="item">
              <span className="n">
                {l.pessoa} pegou {reais(l.valor)}
                <small>{l.descricao} · {dataBR(l.data)}</small>
              </span>
              {podeLancar && <button className="btn-baixa" onClick={() => setModal({ tipo: 'prestar', item: l })}>Prestar contas</button>}
            </div>
          ))}
        </section>
      )}

      <div className="filtros">
        <select value={ano} onChange={(e) => setAno(Number(e.target.value))} aria-label="Ano">
          {[anoHoje - 1, anoHoje, anoHoje + 1].map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
          <option value="">Ano todo</option>
          {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
      </div>

      <h3 className="tit-extrato">Extrato</h3>
      {!extrato.length && <p className="vazio">Nenhum lançamento neste período.</p>}
      <div className="itens">
        {extrato.map((x) => {
          const saida = x.tipo === 'SAIDA';
          const valor = saida && x.status === 'FINALIZADA' ? x.valor_gasto : x.valor;
          const troco = saida && x.status === 'FINALIZADA' ? x.valor - x.valor_gasto : 0;
          return (
            <div key={x.chave} className={`item extrato${x.status === 'CANCELADA' ? ' inativo' : ''}`}>
              <span className="d">{dataBR(x.data).slice(0, 5)}</span>
              <span className="n">
                {x.descricao}
                <small>
                  {saida && `${x.pessoa} · `}
                  {x.status === 'ABERTA' && 'aguardando comprovante · '}
                  {troco > 0 && `retirou ${reais(x.valor)}, devolveu ${reais(troco)} · `}
                  {troco < 0 && `retirou ${reais(x.valor)}, reembolsar ${reais(-troco)} · `}
                  {x.origem === 'mensalidade' && `${x.forma} · `}
                  {x.status === 'CANCELADA' && `cancelado: ${x.cancel_motivo} · `}
                  {x.por && `por ${x.por}`}
                </small>
              </span>
              <span className="item-dir">
                <b className={saida ? 'ruim' : 'ok'}>{saida ? '−' : '+'} {reais(valor)}</b>
                {x.anexo_id && <button className="link" onClick={() => setModal({ tipo: 'anexo', item: x })}>Comprovante</button>}
                {podeLancar && !x.origem && x.status !== 'CANCELADA' && (
                  <button className="link x" onClick={() => setModal({ tipo: 'cancelar', item: x })}>Cancelar</button>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {modal?.tipo === 'entrada' && <EntradaModal onFechar={fechar} onFeito={feito} />}
      {modal?.tipo === 'saida' && <SaidaModal onFechar={fechar} onFeito={feito} />}
      {modal?.tipo === 'prestar' && <PrestarModal saida={modal.item} onFechar={fechar} onFeito={feito} />}
      {modal?.tipo === 'anexo' && <AnexoModal id={modal.item.anexo_id} onFechar={fechar} />}
      {modal?.tipo === 'cancelar' && (
        <TextoModal
          titulo="Cancelar lançamento"
          rotulo="Motivo (o lançamento fica no histórico como cancelado)"
          obrigatorio
          botao="Cancelar lançamento"
          onSalvar={async (m) => { await api.cancelarLancamento(modal.item.id, m); feito(); }}
          onFechar={fechar}
        />
      )}
    </main>
  );
}

function useEnvio(onFeito) {
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);
  async function rodar(fn) {
    setErro('');
    setAguarde(true);
    try {
      await fn();
      onFeito();
    } catch (e) {
      setErro(e.message);
      setAguarde(false);
    }
  }
  return { erro, setErro, aguarde, rodar };
}

function EntradaModal({ onFechar, onFeito }) {
  const [f, setF] = useState({ descricao: '', valor: '', data: hoje() });
  const [arquivo, setArquivo] = useState(null);
  const { erro, setErro, aguarde, rodar } = useEnvio(onFeito);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function enviar(e) {
    e.preventDefault();
    const valor = paraCentavos(f.valor);
    if (!valor) return setErro('Informe o valor.');
    rodar(async () => {
      const anexo_id = arquivo ? await enviarArquivo(arquivo) : null;
      await api.novaEntrada({ ...f, valor, anexo_id });
    });
  }

  return (
    <Modal titulo="Entrada no caixa" onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>De onde veio<input value={f.descricao} onChange={set('descricao')} placeholder="Ex.: venda de lanche, doação" required autoFocus /></label>
        <div className="dois">
          <label>Valor (R$)<input inputMode="decimal" value={f.valor} onChange={set('valor')} required /></label>
          <label>Data<input type="date" value={f.data} onChange={set('data')} required /></label>
        </div>
        <label>Comprovante (opcional)<input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files[0] || null)} /></label>
        <p className="dica">Mensalidades e AVENTURI entram sozinhos quando a tesouraria dá baixa.</p>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Lançar entrada'}</button>
        </div>
      </form>
    </Modal>
  );
}

function SaidaModal({ onFechar, onFeito }) {
  const [f, setF] = useState({ pessoa: '', descricao: '', valor: '', data: hoje() });
  const { erro, setErro, aguarde, rodar } = useEnvio(onFeito);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function enviar(e) {
    e.preventDefault();
    const valor = paraCentavos(f.valor);
    if (!valor) return setErro('Informe o valor.');
    rodar(() => api.novaSaida({ ...f, valor }));
  }

  return (
    <Modal titulo="Saída do caixa" onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>Quem pegou o dinheiro<input value={f.pessoa} onChange={set('pessoa')} required autoFocus /></label>
        <label>Para comprar o quê<input value={f.descricao} onChange={set('descricao')} placeholder="Ex.: material para a classe" required /></label>
        <div className="dois">
          <label>Valor retirado (R$)<input inputMode="decimal" value={f.valor} onChange={set('valor')} required /></label>
          <label>Data<input type="date" value={f.data} onChange={set('data')} required /></label>
        </div>
        <p className="dica">A saída fica em aberto até a pessoa trazer o comprovante da compra.</p>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Salvando…' : 'Registrar saída'}</button>
        </div>
      </form>
    </Modal>
  );
}

function PrestarModal({ saida, onFechar, onFeito }) {
  const [gasto, setGasto] = useState(paraCampo(saida.valor));
  const [arquivo, setArquivo] = useState(null);
  const { erro, setErro, aguarde, rodar } = useEnvio(onFeito);
  const cent = paraCentavos(gasto);
  const dif = cent === null ? 0 : saida.valor - cent;

  function enviar(e) {
    e.preventDefault();
    if (cent === null) return setErro('Informe quanto foi gasto.');
    if (!arquivo) return setErro('Anexe o comprovante da compra.');
    rodar(async () => {
      const anexo_id = await enviarArquivo(arquivo);
      await api.finalizarSaida(saida.id, { valor_gasto: cent, anexo_id });
    });
  }

  return (
    <Modal titulo="Prestar contas" onFechar={onFechar}>
      <p className="resumo-modal"><b>{saida.pessoa}</b> pegou <b>{reais(saida.valor)}</b> em {dataBR(saida.data)}<br />{saida.descricao}</p>
      <form onSubmit={enviar} className="form">
        <label>Quanto foi gasto (R$)<input inputMode="decimal" value={gasto} onChange={(e) => setGasto(e.target.value)} required autoFocus /></label>
        {dif > 0 && <p className="dica ok">Troco a devolver ao caixa: <b>{reais(dif)}</b></p>}
        {dif < 0 && <p className="dica alerta">Gastou mais do que pegou: reembolsar <b>{reais(-dif)}</b> para {saida.pessoa}.</p>}
        <label>Comprovante da compra (nota ou cupom)<input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files[0] || null)} required /></label>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Enviando…' : 'Finalizar'}</button>
        </div>
      </form>
    </Modal>
  );
}
