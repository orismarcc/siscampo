import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { semMovimento } from '.';

/** Contorno da placa: retângulo ou seta para a direita. */
function forma(w: number, h: number, seta?: boolean) {
  const r = 12;
  return seta
    ? `M${r} 0H${w - 30}L${w} ${h / 2}L${w - 30} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`
    : `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;
}

/**
 * Placa de estrada: o cartão principal de uma tela. A cor segue o assunto (recebido verde, finalizados
 * e análises verde folha, fila de atendimentos terra). A luz do contorno corre quando `valor` sobe.
 */
export function Placa({ cor, seta, valor = 0, className, children }: { cor: 'verde' | 'folha' | 'terra'; seta?: boolean; valor?: number; className?: string; children: ReactNode }) {
  const face = useRef<HTMLDivElement>(null), luz = useRef<SVGPathElement>(null), antes = useRef(valor);
  const [t, setT] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = face.current;
    if (!el) return;
    const medir = () => setT((a) => (a.w === el.offsetWidth && a.h === el.offsetHeight ? a : { w: el.offsetWidth, h: el.offsetHeight }));
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(medir); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const subiu = valor > antes.current; antes.current = valor;
    const andando = subiu ? luz.current?.getAnimations?.() ?? [] : [];
    if (!andando.length) return;
    andando.forEach((a) => a.updatePlaybackRate(5));
    const fim = setTimeout(() => andando.forEach((a) => a.updatePlaybackRate(1)), 1700);
    return () => { clearTimeout(fim); andando.forEach((a) => a.updatePlaybackRate(1)); };
  }, [valor]);
  return (
    <div className={cn('placa flex flex-col', `placa-${cor}`, className)}>
      <div ref={face} className={cn('relative isolate flex flex-1 flex-col justify-center py-5 pl-6 sm:py-6 sm:pl-7', seta ? 'pr-14' : 'pr-6 sm:pr-7')}>
        {t.w > 40 && (
          <svg className="placa-face" aria-hidden>
            <path className="chapa" d={forma(t.w, t.h, seta)} />
            <g transform="translate(8 8)"><path d={forma(t.w - 16, t.h - 16, seta)} /><path ref={luz} className="luz" d={forma(t.w - 16, t.h - 16, seta)} pathLength="100" /></g>
          </svg>
        )}
        {children}
      </div>
    </div>
  );
}

/** O número na plaquinha branca. Quando muda, as lâminas viram e mostram o novo. */
export function PlacaNumero({ texto, className, oculto }: { texto: string; className?: string; oculto?: boolean }) {
  const caixa = useRef<HTMLSpanElement>(null), antes = useRef(texto);
  const [vira, setVira] = useState<{ de: string; n: number; passo: number } | null>(null);
  useLayoutEffect(() => {
    const de = antes.current; antes.current = texto;
    const w = caixa.current?.offsetWidth ?? 0;
    if (de === texto || !w || semMovimento()) { setVira(null); return; }
    const n = Math.max(3, Math.round(w / 22));
    setVira({ de, n, passo: w / n });
    const fim = setTimeout(() => setVira(null), 900 + n * 45);
    return () => clearTimeout(fim);
  }, [texto]);
  return (
    <span ref={caixa} data-numero className={cn('placa-numero tabular-nums', className)} aria-hidden={oculto || undefined}>
      {texto}
      {vira && Array.from({ length: vira.n }, (_, i) => (
        <span key={`${texto}${i}`} className="lamina" aria-hidden style={{ '--k': i, left: i * vira.passo, width: vira.passo + 0.6 } as CSSProperties}>
          {[vira.de, texto].map((x, j) => <span key={j}><span style={{ left: 12 - i * vira.passo }}>{x}</span></span>)}
        </span>
      ))}
    </span>
  );
}

/** Linha de placa: nome, pontilhado e valor. */
export function PlacaLinha({ nome, children }: { nome: string; children: ReactNode }) {
  return <div className="placa-linha"><dt>{nome}</dt><dd>{children}</dd></div>;
}
