import { useState } from 'react';
import Modal from './Modal.jsx';
import { CATEGORIAS } from '../datas.js';

export default function EventoModal({ evento, ano, categoriaPadrao, onSalvar, onExcluir, onFechar }) {
  const novo = !evento?.id;
  const [f, setF] = useState({
    titulo: evento?.titulo || '',
    data_inicio: evento?.data_inicio || `${ano}-01-01`,
    data_fim: evento?.data_fim || '',
    categoria: evento?.categoria || categoriaPadrao || 'L',
    local: evento?.local || '',
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmar, setConfirmar] = useState(false);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function enviar(e) {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    try {
      await onSalvar({ ...f, data_fim: f.data_fim || null, local: f.local || null });
    } catch (err) {
      setErro(err.message);
      setSalvando(false);
    }
  }

  async function excluir() {
    if (!confirmar) return setConfirmar(true);
    setSalvando(true);
    try {
      await onExcluir();
    } catch (err) {
      setErro(err.message);
      setSalvando(false);
    }
  }

  return (
    <Modal titulo={novo ? 'Novo evento' : 'Editar evento'} onFechar={onFechar}>
      <form onSubmit={enviar} className="form">
        <label>
          Evento
          <input value={f.titulo} onChange={set('titulo')} required autoFocus />
        </label>
        <div className="dois">
          <label>
            Data
            <input type="date" value={f.data_inicio} onChange={set('data_inicio')} required />
          </label>
          <label>
            Até (opcional)
            <input type="date" value={f.data_fim} min={f.data_inicio} onChange={set('data_fim')} />
          </label>
        </div>
        <label>
          Onde
          <select value={f.categoria} onChange={set('categoria')}>
            {Object.entries(CATEGORIAS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Local (opcional)
          <input value={f.local} onChange={set('local')} placeholder="Ex.: IASD Raiz" />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          {!novo && (
            <button type="button" className="btn-x" onClick={excluir} disabled={salvando}>
              {confirmar ? 'Confirmar exclusão?' : 'Excluir'}
            </button>
          )}
          <button type="button" className="btn-g" onClick={onFechar}>Cancelar</button>
          <button className="btn-p" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}
