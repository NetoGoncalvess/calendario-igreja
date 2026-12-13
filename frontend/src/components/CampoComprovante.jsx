import { useEffect, useRef, useState } from 'react';

// Comprovante: tirar foto com a câmera (celular/iPad/tablet) ou escolher arquivo (foto/PDF).
// No computador, "Tirar foto" abre o seletor de arquivos normal.
export default function CampoComprovante({ rotulo = 'Comprovante', arquivo, onChange, opcional }) {
  const camera = useRef(null);
  const galeria = useRef(null);
  const [previa, setPrevia] = useState('');

  useEffect(() => {
    if (!arquivo || !arquivo.type.startsWith('image/')) return setPrevia('');
    const u = URL.createObjectURL(arquivo);
    setPrevia(u);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);

  function escolher(e) {
    const f = e.target.files[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (f) onChange(f);
  }

  return (
    <div className="comp">
      <span className="comp-rotulo">{rotulo}{opcional && ' (opcional)'}</span>

      {arquivo ? (
        <div className="comp-sel">
          {previa ? <img src={previa} alt="Prévia do comprovante" /> : <span className="comp-pdf">PDF</span>}
          <span className="comp-nome">{arquivo.name || 'Foto da câmera'}</span>
          <button type="button" className="link x" onClick={() => onChange(null)}>Remover</button>
        </div>
      ) : (
        <div className="comp-botoes">
          <button type="button" className="btn-comp" onClick={() => camera.current.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-2.5h6L17 7h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.8" /></svg>
            Tirar foto
          </button>
          <button type="button" className="btn-comp" onClick={() => galeria.current.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6Z" /><path d="M14 3v5h5" /></svg>
            Escolher arquivo
          </button>
        </div>
      )}

      {/* capture="environment" abre a câmera traseira direto no celular/tablet */}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={escolher} />
      <input ref={galeria} type="file" accept="image/*,application/pdf" hidden onChange={escolher} />
    </div>
  );
}
