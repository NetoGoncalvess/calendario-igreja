import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';

// Gera o PDF e oferece Baixar / Compartilhar (WhatsApp etc. no celular e iPad).
// gerar(): Promise<jsPDF>; opcoes: conteúdo extra mostrado antes de gerar
export default function PdfModal({ titulo, nome, gerar, children, onFechar }) {
  const [estado, setEstado] = useState(children ? 'opcoes' : 'gerando');
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState('');

  async function fazer() {
    setEstado('gerando');
    setErro('');
    try {
      const doc = await gerar();
      doc.setProperties({ title: nome.replace(/\.pdf$/, '') });
      const blob = doc.output('blob');
      setArquivo(new File([blob], nome, { type: 'application/pdf' }));
      setEstado('pronto');
    } catch (e) {
      setErro('Não foi possível gerar o PDF. ' + e.message);
      setEstado(children ? 'opcoes' : 'erro');
    }
  }
  // Sem opções: já gera ao abrir
  useEffect(() => { if (!children) fazer(); }, []);

  function baixar() {
    const url = URL.createObjectURL(arquivo);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function abrir() {
    window.open(URL.createObjectURL(arquivo), '_blank');
  }
  const podeCompartilhar = arquivo && navigator.canShare?.({ files: [arquivo] });
  async function compartilhar() {
    try { await navigator.share({ files: [arquivo], title: nome }); } catch { /* cancelado */ }
  }

  return (
    <Modal titulo={titulo} onFechar={onFechar}>
      <div className="form">
        {estado === 'opcoes' && children}
        {estado === 'gerando' && <p className="vazio">Gerando o PDF…</p>}
        {estado === 'pronto' && (
          <p className="pdf-pronto"><b>{nome}</b><small>PDF pronto. {podeCompartilhar ? 'Toque em Compartilhar para mandar pelo WhatsApp com este nome.' : 'Baixe ou abra para enviar.'}</small></p>
        )}
        {erro && <p className="erro">{erro}</p>}
        <div className="acoes">
          <button type="button" className="btn-g" onClick={onFechar}>Fechar</button>
          {estado === 'opcoes' && <button type="button" className="btn-p" onClick={fazer}>Gerar PDF</button>}
          {estado === 'pronto' && (
            <>
              {!podeCompartilhar && <button type="button" className="btn-g" onClick={abrir}>Abrir</button>}
              {podeCompartilhar && <button type="button" className="btn-g" onClick={compartilhar}>Compartilhar</button>}
              <button type="button" className="btn-p" onClick={baixar}>Baixar PDF</button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
