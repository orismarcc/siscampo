import { createContext, useContext, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const Visto = createContext(true);
/** O bloco em volta já apareceu na tela? Fora de um bloco, sempre sim. Serve para as barras crescerem na hora certa. */
export const useVisto = () => useContext(Visto);

/** Luz que percorre o contorno do que estiver em volta (que precisa ser `relative`). */
export const Contorno = ({ sempre, className }: { sempre?: boolean; className?: string }) => <span aria-hidden className={cn('vivo-contorno', sempre && 'sempre', className)} />;

/**
 * Um assunto da tela, com contorno: faixa de cima com ícone e frase, divisória e o conteúdo.
 * Surge quando entra na tela; a luz dá uma volta ali e de novo quando `pulso` muda.
 */
export function Bloco({ icone: Icone, titulo, legenda, pulso = '', className, corpo, children }: { icone: ComponentType<{ className?: string }>; titulo: ReactNode; legenda?: ReactNode; pulso?: string; className?: string; corpo?: string; children: ReactNode }) {
  const eu = useRef<HTMLElement>(null);
  const [visto, setVisto] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (visto || !eu.current) return;
    const io = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) setVisto(true); }, { rootMargin: '0px 0px -6% 0px' });
    io.observe(eu.current);
    return () => io.disconnect();
  }, [visto]);
  return (
    <section ref={eu} data-visto={visto} onPointerMove={(e) => { const c = e.currentTarget, r = c.getBoundingClientRect(); c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`); }}
      className={cn('vivo-bloco relative flex min-w-0 flex-col rounded-2xl border-[1.5px] bg-card', className)}>
      {visto && <Contorno key={pulso} />}
      <header className="vivo-faixa flex items-center gap-3 rounded-t-[14px] border-b-[1.5px] px-3.5 py-3 sm:px-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground" aria-hidden><Icone className="h-5 w-5" /></span>
        <div className="min-w-0"><h2 className="text-balance text-[19px] font-bold leading-tight tracking-tight sm:text-[21px]">{titulo}</h2>{legenda && <p className="mt-0.5 text-[15px] leading-snug text-foreground/75">{legenda}</p>}</div>
      </header>
      <div className={cn('flex-1 p-3.5 sm:p-5', corpo)}><Visto.Provider value={visto}>{children}</Visto.Provider></div>
    </section>
  );
}

/** Quadros lado a lado, separados por uma linha fina. A última fileira estica para não sobrar buraco. */
export function Casas({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('vivo-casas flex flex-wrap gap-[1.5px] overflow-hidden rounded-xl border-[1.5px] bg-border [&>*]:min-w-0 [&>*]:flex-[1_1_148px] [&>*]:bg-card', className)}>{children}</div>;
}
