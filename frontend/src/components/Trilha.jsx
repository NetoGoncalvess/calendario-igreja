// Trilha de pegadas: 10 pegadas (uma a cada 10%) e a barraca no fim.
const FRASES = [
  [100, 'Ficha completa'],
  [75, 'Quase no acampamento'],
  [50, 'Meio do caminho'],
  [25, 'Na trilha'],
  [0, 'Começando a trilha'],
];
export const fraseTrilha = (pct) => FRASES.find(([n]) => pct >= n)[1];

export default function Trilha({ pct, estado }) {
  const acesas = Math.floor(pct / 10);
  const completa = pct >= 100;
  return (
    <span className={`trilha${completa ? ' completa' : ''}`} title={`${pct}% · ${fraseTrilha(pct)}`}>
      <svg viewBox="0 0 156 22" width="156" height="22" role="img" aria-label={`Ficha ${pct}% preenchida`}>
        {/* caminho tracejado */}
        <path d="M3 11 Q 40 4 70 12 T 136 10" fill="none" className="trilha-chao" strokeWidth="1.4" strokeDasharray="2 3" />
        {Array.from({ length: 10 }, (_, i) => {
          const x = 8 + i * 12.6;
          const y = i % 2 ? 7.5 : 14; // pé esquerdo / direito
          return (
            <g key={i} transform={`translate(${x} ${y}) rotate(${i % 2 ? -10 : 10})`} className={i < acesas ? 'pe on' : 'pe'}>
              {/* sola, salto e as travas da bota */}
              <ellipse cx="1.8" cy="0" rx="3.7" ry="2.5" />
              <ellipse cx="-4" cy="0" rx="2" ry="1.9" />
              <rect x="-1.6" y="-0.4" width="1.2" height="0.8" className="vao" />
            </g>
          );
        })}
        {/* barraca */}
        <g className="barraca" transform="translate(138 3)">
          <path d="M8 0 L16 15 H0 Z" />
          <path d="M8 6 L11 15 H5 Z" className="porta" />
        </g>
      </svg>
      <span className="trilha-txt"><b>{pct}%</b> {estado || fraseTrilha(pct)}</span>
    </span>
  );
}
