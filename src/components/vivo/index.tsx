import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import './vivo.css';

export const semMovimento = () => typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEZ = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Um número que gira até o valor novo. O texto inteiro fica para leitores de tela; os algarismos são só desenho. */
export function NumeroVivo({ texto, className }: { texto: string; className?: string }) {
  const [pronto, setPronto] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setPronto(true)); return () => cancelAnimationFrame(t); }, []);
  const letras = [...texto];
  return (
    <span className={cn('relative inline-block whitespace-nowrap tabular-nums', className)}>
      <span className="sr-only">{texto}</span>
      <span className="vivo-n" aria-hidden>
        {letras.map((c, i) => {
          // A chave conta da direita: os centavos continuam os mesmos quando o número ganha uma casa.
          const k = letras.length - i;
          return /\d/.test(c)
            ? <span key={k} className="r" style={{ '--k': Math.min(k, 9) } as React.CSSProperties}><span style={{ '--d': pronto ? c : 0 } as React.CSSProperties}>{DEZ.map((n) => <span key={n}>{n}</span>)}</span></span>
            : <span key={`${k}${c}`}>{c}</span>;
        })}
      </span>
    </span>
  );
}

export { Composicao, Destaque, DestaqueLinha, DestaqueNumero, DestaqueTraco } from './Destaque';
export { Bloco, Casas, Contorno, useVisto } from './Bloco';

export interface BarraDoMes { id: number; nome: string; valor: number; rotulo: ReactNode; descricao: string; futuro?: boolean }

/** Barras por mês com a moldura que desliza até o mês escolhido. */
export function BarrasDosMeses({ barras, escolhido, escolher, cor = 'hsl(var(--primary))' }: { barras: BarraDoMes[]; escolhido: number; escolher: (id: number) => void; cor?: string }) {
  const [cresceu, setCresceu] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setCresceu(true)); return () => cancelAnimationFrame(t); }, []);
  const maior = Math.max(1, ...barras.map((b) => b.valor));
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', `${escolhido}/${barras.length}`);
  return (
    <div ref={caixa} style={{ '--cor': cor } as React.CSSProperties} className="relative flex h-40 min-w-0 shrink-0 items-stretch gap-0.5 sm:h-44 sm:gap-1.5">
      <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-0 left-0 rounded-[10px] border-2 border-[color:var(--cor)] bg-card/60" />
      {barras.map((b, i) => {
        const ativo = b.id === escolhido;
        return (
          <button key={b.id} type="button" disabled={b.futuro} aria-pressed={ativo} aria-label={b.descricao} onClick={() => escolher(b.id)}
            className="group relative flex min-w-0 flex-1 flex-col justify-end rounded-[10px] px-[3px] py-1 text-center text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default sm:px-1.5 sm:text-[13px]">
            <span className="flex min-h-0 flex-1 flex-col justify-end">
              <span className={cn('mb-1 h-4 whitespace-nowrap tabular-nums', ativo ? 'font-bold text-foreground' : 'text-foreground/75')}>{b.futuro ? '' : b.rotulo}</span>
              <span data-barra className={cn('vivo-barra relative block w-full overflow-hidden rounded-t', 'bg-[color:var(--cor)]', ativo ? 'vivo-seiva' : 'opacity-40 group-hover:opacity-60')}
                style={{ height: cresceu && !b.futuro ? `max(2px, calc((100% - 20px) * ${Math.max(0, b.valor) / maior}))` : 0, transitionDelay: `${i * 25}ms` }} />
            </span>
            <span className={cn('mt-1', ativo ? 'font-bold' : 'text-foreground/75')}>{b.nome.slice(0, 3)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Moldura que acompanha o item escolhido dentro da caixa, também quando a tela muda de largura. */
export function useMoldura<T extends HTMLElement>(seletor: string, chave: string) {
  const caixa = useRef<T>(null), moldura = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const por = () => {
      const alvo = caixa.current?.querySelector<HTMLElement>(seletor), m = moldura.current;
      if (!m) return;
      m.style.visibility = alvo ? '' : 'hidden';
      if (alvo) { m.style.width = `${alvo.offsetWidth}px`; m.style.transform = `translateX(${alvo.offsetLeft}px)`; }
    };
    por();
    if (!caixa.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(por); ro.observe(caixa.current);
    return () => ro.disconnect();
  }, [seletor, chave]);
  return { caixa, moldura };
}

/** Quem entrou na mesma lista desde a última vez. O que veio no fim, pelo "Mostrar mais", não conta. */
export function useNovos(ids: string[], chave: string): Set<string> {
  const antes = useRef<{ chave: string; ids: Set<string> } | null>(null);
  const [novos, setNovos] = useState<Set<string>>(new Set());
  const lista = ids.join();
  useEffect(() => {
    const a = antes.current;
    if (a?.chave === chave && a.ids.size) {
      const ultimo = ids.reduce((u, id, i) => (a.ids.has(id) ? i : u), -1);
      const n = ids.filter((id, i) => i < ultimo && !a.ids.has(id));
      if (n.length) setNovos(new Set(n));
    }
    antes.current = { chave, ids: new Set(ids) };
  }, [lista, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  return novos;
}

/** O valor sai de um ponto da tela e pousa no destino. Sem movimento no aparelho, não faz nada. */
export async function voarAte(de: Element | null, para: Element | null, texto: string) {
  if (!de || !para || semMovimento() || !document.body.animate) return;
  const p = para.getBoundingClientRect();
  if (p.top < 60 || p.bottom > innerHeight) { para.scrollIntoView({ block: 'center', behavior: 'smooth' }); await new Promise((r) => setTimeout(r, 550)); }
  const a = de.getBoundingClientRect(), b = para.getBoundingClientRect(), c = document.createElement('div');
  c.className = 'vivo-voa'; c.textContent = texto; c.setAttribute('aria-hidden', 'true'); document.body.append(c);
  const w = c.offsetWidth / 2, x0 = a.left + a.width / 2 - w, y0 = Math.min(Math.max(a.top, 20), innerHeight - 60);
  const x1 = Math.max(8, Math.min(b.left + b.width / 2 - w, innerWidth - 2 * w - 8)), y1 = b.top - c.offsetHeight / 2;
  try {
    await c.animate([
      { transform: `translate(${x0}px,${y0}px) scale(.6)`, opacity: 0 },
      { transform: `translate(${x0}px,${y0 - 26}px) scale(1.05)`, opacity: 1, offset: 0.22, easing: 'cubic-bezier(.4,0,.3,1)' },
      { transform: `translate(${x1}px,${y1 - 30}px) scale(1)`, opacity: 1, offset: 0.8 },
      { transform: `translate(${x1}px,${y1 + 18}px) scale(.35)`, opacity: 0 },
    ], { duration: 950, fill: 'both' }).finished;
  } catch { /* a tela foi trocada no meio */ } finally { c.remove(); }
}

