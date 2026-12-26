import type { ReactNode } from 'react';
import type { Figura } from '@/lib/servicos';

const Roda = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g className="gira"><circle className="p" cx={x} cy={y} r={r} /><circle className="m" cx={x} cy={y} r={r * 0.52} /><path className="f f2" d={`M${x - r * 0.42} ${y}H${x + r * 0.42}M${x} ${y - r * 0.42}V${y + r * 0.42}`} /></g>
);
const Trator = () => <><path className="m" d="M76 44V24h22l6 17h22q6 0 6 6v12H76z" /><path className="v" d="M81 28h14l5 14H81z" /><path className="f f3" d="M118 40V24" /><Roda x={84} y={58} r={16} /><Roda x={122} y={64} r={10} /></>;
const Caminhao = () => <><path className="m" d="M100 32h19q4 0 6 4l6 13v15h-31z" /><path className="v" d="M106 37h12l6 12h-18z" /><path className="n" d="M12 60h122v6H12z" />{[32, 52, 116].map((x) => <Roda key={x} x={x} y={66} r={8.5} />)}</>;

const D: Partial<Record<Figura, ReactNode>> = {
  trator: <Trator />,
  pc: <><rect className="p" x="20" y="57" width="72" height="17" rx="8.5" /><g className="q" opacity=".5">{[31, 48, 65, 81].map((x) => <circle key={x} cx={x} cy="65.5" r="4" />)}</g><path className="m" d="M24 34h30V16h22q4 0 5 4l5 14v20H24z" /><path className="v" d="M59 20h15l5 15H59z" /><g className="braco"><path className="f lanca" d="M80 44L103 14L126 36" /><path className="p" d="M118 34l14 2-3 16q-12 2-17-8z" /></g></>,
  grade: <><Trator /><path className="f" d="M70 58H14" />{[20, 33, 46, 59].map((x) => <ellipse key={x} className="b" cx={x} cy="64" rx="5" ry="10" />)}</>,
  pa: <><path className="m" d="M16 40h20V18h24l5 22h22v20H16z" /><path className="v" d="M41 22h15l4 17H41z" /><g className="braco"><path className="f lanca" d="M72 42L104 54" /><path className="p" d="M100 42q4 20 34 22v7h-28q-14-6-6-29z" /></g><Roda x={34} y={61} r={13.5} /><Roda x={80} y={61} r={13.5} /></>,
  rocadeira: <><Trator /><path className="f" d="M70 56L56 58" /><path className="n" d="M12 54h46v10H12z" /><path className="f f3" d="M14 69h42" /><path className="g" d="M4 76l3-12 3 12z" /></>,
  planta: <><Trator /><path className="n" d="M14 34h44l-6 18H20z" /><path className="f f3" d="M70 58H18M24 52v14M36 52v14M48 52v14" /><g className="t sobe">{[24, 36, 48].map((x) => <circle key={x} cx={x} cy="71" r="2.5" />)}</g></>,
  furo: <><Trator /><path className="f" d="M70 50L38 28" /><rect className="n" x="26" y="20" width="22" height="12" rx="3" /><g className="fura"><path className="f f3" d="M37 34V74M29 40l16 5M29 49l16 5M29 58l16 5" /></g></>,
  calcario: <><path className="b sobe" d="M14 40q14-22 34-18t42 18z" /><path className="n" d="M8 38h86l-4 22H12z" /><Caminhao /></>,
  carga: <><g className="sobe"><path className="t" d="M14 38h24v22H14zM41 38h24v22H41zM28 15h24v21H28z" /><path className="f f2" d="M26 38v22M53 38v22M40 15v21" /></g><path className="t" d="M68 38h24v22H68z" /><Caminhao /></>,
  tecnica: <><rect className="b" x="40" y="8" width="54" height="66" rx="5" /><rect className="n" x="55" y="3" width="24" height="11" rx="3" /><path className="f f3" d="M50 26h20M50 37h34M50 48h26" /><g className="sobe"><path className="g" d="M96 74q-2-18-20-19 1 17 20 19zM96 74q0-24 24-27-1 24-24 27z" /></g></>,
  projeto: <><path className="n" d="M26 18h30l8 9h48v46H26z" /><g className="sobe"><rect className="b" x="38" y="10" width="62" height="44" rx="3" /><path className="f f3" d="M47 22h34M47 32h44" /></g><path className="m" d="M26 38h94l-8 36H26z" /></>,
  muda: <><g className="sobe"><path className="f caule" d="M70 54V24" /><path className="g" d="M70 38q-22 0-26-20 24-2 26 20zM70 28q0-20 24-22 2 22-24 22z" /></g><path className="t" d="M50 50h40l-5 24H55z" /></>,
  peixe: <g className="sobe"><path className="a" d="M28 42q30-32 66 0-36 32-66 0zM90 42l24-16v32z" /><circle className="q" cx="46" cy="38" r="4" /></g>,
  leite: <><path className="b" d="M52 24h36v-8H52zM46 38l10-13h28l10 13v36H46z" /><path className="f f3" d="M52 52h36M96 40q18 4 14 26" /></>,
  ave: <><g className="sobe"><path className="m" d="M42 52q0-18 18-20 2-16 16-16t16 15q0 8-6 13 2 22-20 22-24 0-24-14z" /><path className="n" d="M91 27l12 5-12 5zM52 48q12 12 24 0 0 12-12 12t-12-12z" /><circle className="p" cx="80" cy="28" r="2.5" /></g><path className="f f2" d="M60 65v9M72 65v9" /></>,
  poco: <><path className="f" d="M44 74L66 8h8l22 66M52 52h36M58 34h24" /><path className="a sobe" d="M70 40q10 14 0 20-10-6 0-20z" /></>,
  caixa: <><path className="t" d="M38 30h66v44H38z" /><path className="n" d="M34 22h74v12H34z" /><path className="f f3" d="M71 22v52" /><g className="sobe"><path className="g" d="M71 20q-16 0-20-14 18-2 20 14zM71 20q0-15 19-17 1 17-19 17z" /></g></>,
};

const IGUAL: Partial<Record<Figura, Figura>> = { retro: 'pa', furador: 'furo', acai: 'muda', banana: 'muda', cupuacu: 'muda', limao: 'muda', ponka: 'muda' };

/** Reserva para quando nenhuma foto abre (sem internet, por exemplo). */
export const Desenho = ({ qual }: { qual: Figura }) => <svg className="srv-des" viewBox="0 0 142 76" preserveAspectRatio="xMidYMax meet" aria-hidden="true">{D[IGUAL[qual] ?? qual]}</svg>;
