import type { ElementType } from 'react';
import { NumeroVivo } from '@/components/vivo';
import { cn } from '@/lib/utils';

export interface CartaoServico { id: string; nome: string; n: number; icone: ElementType; ligado: boolean; alternar: () => void }

/** Quantos atendimentos há de cada serviço. Tocar mostra só aquele; tocar de novo volta. Zerados ficam de fora. */
export function PorServico({ titulo, cartoes }: { titulo: string; cartoes: CartaoServico[] }) {
  const visiveis = cartoes.filter((c) => c.n > 0 || c.ligado);
  if (!visiveis.length) return null;
  return (
    <section aria-label={titulo}>
      <h2 className="mb-1.5 text-sm text-muted-foreground">{titulo}</h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(148px,1fr))]">
        {visiveis.map(({ id, nome, n, icone: Icone, ligado, alternar }, i) => (
          <button key={id} type="button" aria-pressed={ligado} onClick={alternar} style={{ '--i': i } as React.CSSProperties}
            className={cn('vivo-entra group flex min-h-[60px] min-w-0 flex-col rounded-lg border px-3 py-2 text-left outline-none transition-[background-color,border-color,box-shadow,transform] duration-200 active:scale-[.97] focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
              ligado ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_0_2px_#f5a80c]' : 'bg-card hover:border-primary hover:shadow-[0_0_0_1px_hsl(var(--primary))]')}>
            <span className="flex w-full items-center justify-between gap-2">
              <span className="text-xl font-bold leading-tight"><NumeroVivo texto={String(n)} /></span>
              <Icone className={cn('h-4 w-4 shrink-0 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-125 motion-reduce:transition-none', ligado ? 'opacity-90' : 'text-primary/70')} aria-hidden />
            </span>
            <span className={cn('mt-0.5 text-[13px] leading-tight', !ligado && 'text-foreground/80')}>{nome}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
