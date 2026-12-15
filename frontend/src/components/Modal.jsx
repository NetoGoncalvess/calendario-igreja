import { useEffect } from 'react';

export default function Modal({ titulo, onFechar, children, largo }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onFechar();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onFechar]);

  return (
    <div className="ov" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className={`modal${largo ? ' modal-largo' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <h3>{titulo}</h3>
        {children}
      </div>
    </div>
  );
}
