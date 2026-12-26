import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Contorno, useVisto } from './Bloco';
import { NumeroVivo } from '.';

/**
 * O cartão principal de uma tela: fundo claro e contorno verde. A luz dá uma volta no contorno
 * quando o cartão aparece e quando `valor` muda, e para.
 */
export function Destaque({ valor, className, children }: { valor?: number | string; className?: string; children: ReactNode }) {
  return <div className={cn('vivo-destaque relative flex flex-col rounded-2xl border-[2.5px] border-primary bg-card px-4 pb-2 pt-4 sm:px-5', className)}><Contorno key={valor} />{children}</div>;
}

/** O número grande, com o que ele conta ao lado. Sem `legenda`, só o número. */
export function DestaqueNumero({ texto, legenda, oculto, className }: { texto: string; legenda?: string; oculto?: boolean; className?: string }) {
  return (
    <p data-numero aria-hidden={oculto || undefined} className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
      <NumeroVivo texto={texto} className={cn('text-[38px] font-extrabold tracking-tight text-primary sm:text-[42px]', className)} />
      {legenda && <span className="text-[15px]">{legenda}</span>}
    </p>
  );
}

/** Traço curto entre o número e as linhas, quando não há partes para mostrar em barra. */
export const DestaqueTraco = () => <span aria-hidden className="mb-1 mt-2 block h-1 w-12 rounded-full bg-primary" />;

/** Quanto cada parte pesa no total. A cor é de cada parte, não da posição. */
export function Composicao({ partes }: { partes: { cor: number; valor: number }[] }) {
  const visto = useVisto();
  return (
    <div aria-hidden data-composicao className="mb-1 mt-2 flex h-3.5 gap-0.5 overflow-hidden rounded-full">
      {visto && partes.filter((p) => p.valor > 0).map((p) => <span key={p.cor} className={`vivo-parte parte-${p.cor}`} style={{ flexGrow: p.valor }} />)}
    </div>
  );
}

/** Linha do cartão: nome e valor. Com `cor`, o quadradinho liga a linha ao pedaço dela na barra. */
export function DestaqueLinha({ nome, cor, children }: { nome: string; cor?: number; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t py-2 text-base first:border-t-0">
      <dt className="min-w-0">{cor !== undefined && <span aria-hidden className={`parte-${cor} mr-2.5 inline-block h-3 w-3 rounded-[3px]`} />}{nome}</dt>
      <dd className="whitespace-nowrap font-bold tabular-nums">{children}</dd>
    </div>
  );
}
