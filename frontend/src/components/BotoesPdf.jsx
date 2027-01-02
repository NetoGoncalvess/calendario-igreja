import { useState } from 'react';

// Botões de PDF direto na tela: "Baixar PDF" e, no celular/iPad, "Compartilhar" (WhatsApp etc.).
// gerar(): Promise<jsPDF>. O PDF é gerado na hora do toque, sem abrir outra janela.
const podeCompartilharArquivos = (() => {
  try {
    return !!navigator.canShare?.({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] });
  } catch {
    return false;
  }
})();

export default function BotoesPdf({ nome, gerar, rotulo = 'Baixar PDF', classe = 'btn-g' }) {
  const [aguarde, setAguarde] = useState('');
  const [erro, setErro] = useState('');

  async function arquivo() {
    const doc = await gerar();
    doc.setProperties({ title: nome.replace(/\.pdf$/, '') });
    return new File([doc.output('blob')], nome, { type: 'application/pdf' });
  }
  function baixar(f) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function fazer(tipo) {
    setAguarde(tipo);
    setErro('');
    try {
      const f = await arquivo();
      if (tipo === 'compartilhar') {
        try {
          await navigator.share({ files: [f], title: nome });
        } catch (e) {
          // cancelado pelo usuário: nada a fazer; outro erro: baixa o arquivo
          if (e?.name !== 'AbortError') baixar(f);
        }
      } else {
        baixar(f);
      }
    } catch (e) {
      setErro('Não foi possível gerar o PDF.');
      console.error(e);
    } finally {
      setAguarde('');
    }
  }

  return (
    <>
      <button type="button" className={classe} onClick={() => fazer('baixar')} disabled={!!aguarde}>
        {aguarde === 'baixar' ? 'Gerando…' : rotulo}
      </button>
      {podeCompartilharArquivos && (
        <button type="button" className="btn-g" onClick={() => fazer('compartilhar')} disabled={!!aguarde}>
          {aguarde === 'compartilhar' ? 'Gerando…' : 'Compartilhar'}
        </button>
      )}
      {erro && <span className="erro">{erro}</span>}
    </>
  );
}
