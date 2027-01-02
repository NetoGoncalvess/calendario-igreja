import { useEffect } from 'react';
import { usarTema } from '../tema.js';

// Menu lateral (celular e iPad em pé), no modelo do Agende+: logo, telas com ícones,
// grupo "Gestão" separado e um número em Cadastro quando há fichas para conferir.
const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
export const ICONES = {
  calendario: <svg viewBox="0 0 24 24" {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  criancas: <svg viewBox="0 0 24 24" {...p}><circle cx="9" cy="8" r="3.3" /><path d="M3 20c.6-3.4 3-5.4 6-5.4s5.4 2 6 5.4" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.6c2.4.2 4 1.9 4.5 4.9" /></svg>,
  mensalidades: <svg viewBox="0 0 24 24" {...p}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>,
  caixa: <svg viewBox="0 0 24 24" {...p}><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><rect x="3.5" y="8" width="17" height="12" rx="2.5" /><path d="M16 14h2" /></svg>,
  config: <svg viewBox="0 0 24 24" {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2.5v3M12 18.5v3M4.2 6l2.1 2.1M17.7 15.9l2.1 2.1M2.5 12h3M18.5 12h3M4.2 18l2.1-2.1M17.7 8.1l2.1-2.1" /></svg>,
  usuarios: <svg viewBox="0 0 24 24" {...p}><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20.5c.8-4 3.8-6.3 7.5-6.3s6.7 2.3 7.5 6.3" /></svg>,
};

export default function MenuLateral({ abas, atual, contagem, usuario, onIr, onFechar, onUsuario }) {
  const [tema, trocarTema] = usarTema();
  const escuro = tema === 'dark';
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', esc);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', esc); document.body.style.overflow = antes; };
  }, []);

  const principais = abas.filter((a) => !a.gestao);
  const gestao = abas.filter((a) => a.gestao);
  const item = (a) => (
    <button key={a.id} className="ml-item" aria-current={atual === a.id ? 'page' : undefined} onClick={() => { onIr(a.id); onFechar(); }}>
      <span className="ml-ic" aria-hidden="true">{ICONES[a.id]}</span>
      <span className="ml-nome">{a.nome}</span>
      {contagem[a.id] > 0 && <span className="ml-badge" aria-label={`${contagem[a.id]} para conferir`}>{contagem[a.id]}</span>}
    </button>
  );

  return (
    <div className="ml-fundo" onClick={onFechar}>
      <aside className="ml" role="dialog" aria-modal="true" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
        <div className="ml-marca">
          <img src="/logo-192.png" alt="" width="44" height="44" />
          <span>EDIFICADORES<small>Clube de Aventureiros</small></span>
        </div>
        <nav>
          {principais.map(item)}
          {gestao.length > 0 && (
            <>
              <hr />
              <p className="ml-grupo">Gestão</p>
              {gestao.map(item)}
            </>
          )}
        </nav>
        <div className="ml-rodape">
        <button className="ml-item ml-tema" onClick={trocarTema} role="switch" aria-checked={escuro}>
          <span className="ml-ic" aria-hidden="true">
            {escuro
              ? <svg viewBox="0 0 24 24" {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
              : <svg viewBox="0 0 24 24" {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></svg>}
          </span>
          <span className="ml-nome">Tema {escuro ? 'escuro' : 'claro'}<small>Toque para trocar</small></span>
          <span className={`ml-chave${escuro ? ' on' : ''}`} aria-hidden="true"><i /></span>
        </button>
        {usuario && (
          <button className="ml-usuario" onClick={() => { onFechar(); onUsuario(); }}>
            <span className="ml-ic" aria-hidden="true">{ICONES.usuarios}</span>
            <span className="ml-nome">{usuario.nome}<small>{usuario.login}</small></span>
          </button>
        )}
        </div>
      </aside>
    </div>
  );
}
