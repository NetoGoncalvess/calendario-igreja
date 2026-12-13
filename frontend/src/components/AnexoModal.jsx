import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import { baixarAnexo } from '../api.js';

// Mostra o comprovante (foto na tela; PDF com botão para abrir)
export default function AnexoModal({ id, onFechar }) {
  const [url, setUrl] = useState('');
  const [tipo, setTipo] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    let u = '';
    baixarAnexo(id)
      .then((b) => {
        u = URL.createObjectURL(b);
        setTipo(b.type);
        setUrl(u);
      })
      .catch((e) => setErro(e.message));
    return () => u && URL.revokeObjectURL(u);
  }, [id]);

  return (
    <Modal titulo="Comprovante" onFechar={onFechar}>
      {erro && <p className="erro">{erro}</p>}
      {!url && !erro && <p className="vazio">Carregando…</p>}
      {url && tipo.startsWith('image/') && <img className="comprovante" src={url} alt="Comprovante" />}
      {url && !tipo.startsWith('image/') && (
        <p><a className="btn-p link-btn" href={url} target="_blank" rel="noreferrer">Abrir PDF</a></p>
      )}
      <div className="acoes">
        <button type="button" className="btn-g" onClick={onFechar}>Fechar</button>
      </div>
    </Modal>
  );
}
