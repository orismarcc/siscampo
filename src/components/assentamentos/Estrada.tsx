import { useEffect, useState, type CSSProperties } from 'react';

const Trator = () => (
  <svg className="ass-trator" viewBox="0 0 46 36">
    <g className="ass-corpo"><path d="M9 5h15l3 11H7z" fill="#cfe6f5" stroke="#8a4a00" strokeWidth="2.4" /><path d="M6 15h34q3 0 3 3v8H6z" fill="#f0a21c" /><path d="M36 6h3v10h-3z" fill="#4a3a20" /></g>
    <g className="ass-roda"><circle cx="13" cy="25" r="10" fill="#22262b" /><circle cx="13" cy="25" r="4.6" fill="#ffd768" /><path d="M13 15.6v18.8M3.6 25h18.8" stroke="#5a626c" strokeWidth="1.6" /></g>
    <g className="ass-roda"><circle cx="37" cy="29" r="6" fill="#22262b" /><circle cx="37" cy="29" r="2.4" fill="#ffd768" /><path d="M37 23.4v11.2" stroke="#5a626c" strokeWidth="1.4" /></g>
  </svg>
);

/** O trator anda até `ate` (0 a 1). É só desenho: os números vão escritos ao lado. */
export function Estrada({ ate, i = 0 }: { ate: number; i?: number }) {
  const [saiu, setSaiu] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setSaiu(true)); return () => cancelAnimationFrame(t); }, []);
  return <span aria-hidden className="ass-via" data-todos={saiu && ate >= 1} style={{ '--p': saiu ? ate : 0, '--i': i } as CSSProperties}><span className="ass-feito" /><Trator /></span>;
}
