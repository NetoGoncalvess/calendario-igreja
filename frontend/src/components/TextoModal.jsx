import { useState } from 'react';
import Modal from './Modal.jsx';

// Modal de um campo só: usado para login (senha) e para o tema do mês
export default function TextoModal({ titulo, rotulo, valor = '', tipo = 'text', obrigatorio, botao = 'Salvar', onSalvar, onFechar }) {
  const [v, setV] = useState(valor);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      await onSalvar(v.trim());
    } catch (err) {
      setErro(err.message);
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={titulo} onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>
          {rotulo}
          <input type={tipo} value={v} onChange={(e) => setV(e.target.value)} required={obrigatorio} autoFocus />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={salvando}>{salvando ? 'Aguarde…' : botao}</button>
        </div>
      </form>
    </Modal>
  );
}
