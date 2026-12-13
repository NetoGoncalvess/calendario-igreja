import { useState } from 'react';
import Modal from './Modal.jsx';
import * as api from '../api.js';
import { reais, paraCentavos, paraCampo, hoje, enviarArquivo, nomeCobranca } from '../util.js';

const FORMAS = ['Pix', 'Dinheiro', 'Cartão', 'Transferência'];

// Baixa de mensalidade/AVENTURI: só com comprovante anexado.
// Aceita valor menor que o total (parcela); o restante continua em aberto.
export default function BaixaModal({ cobranca: c, onFeito, onFechar }) {
  const restante = c.valor - c.pago;
  const [valor, setValor] = useState(paraCampo(restante));
  const [data, setData] = useState(hoje());
  const [forma, setForma] = useState('Pix');
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState('');
  const [aguarde, setAguarde] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    const cent = paraCentavos(valor);
    if (!cent) return setErro('Informe o valor pago.');
    if (cent > restante) return setErro(`O valor passa do que falta (${reais(restante)}).`);
    if (!arquivo) return setErro('Anexe o comprovante: sem ele não dá baixa.');
    setAguarde(true);
    try {
      const anexo_id = await enviarArquivo(arquivo);
      await api.darBaixa(c.id, { valor: cent, data, forma, anexo_id });
      onFeito();
    } catch (err) {
      setErro(err.message);
      setAguarde(false);
    }
  }

  return (
    <Modal titulo="Dar baixa" onFechar={onFechar}>
      <p className="resumo-modal">
        <b>{c.crianca}</b> · {nomeCobranca(c)}<br />
        Valor {reais(c.valor)}{c.pago > 0 && <> · já pago {reais(c.pago)}</>} · <b>falta {reais(restante)}</b>
      </p>
      <form onSubmit={enviar} className="form">
        <div className="dois">
          <label>
            Valor pago (R$)
            <input inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} required />
          </label>
          <label>
            Data
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} required />
          </label>
        </div>
        {c.tipo === 'AVENTURI' && <p className="dica">Pode ser uma parcela ou o valor todo.</p>}
        <label>
          Forma
          <select value={forma} onChange={(e) => setForma(e.target.value)}>
            {FORMAS.map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label>
          Comprovante (foto ou PDF)
          <input type="file" accept="image/*,application/pdf" onChange={(e) => setArquivo(e.target.files[0] || null)} required />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={aguarde}>{aguarde ? 'Enviando…' : 'Confirmar baixa'}</button>
        </div>
      </form>
    </Modal>
  );
}
