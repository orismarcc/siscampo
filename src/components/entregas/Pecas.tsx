import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const TECLA = 'vivo-tecla inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card px-4 text-base font-semibold disabled:opacity-50';
export const Falhou = ({ texto, tentar }: { texto: string; tentar: () => void }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4"><p className="flex-[1_1_240px] font-semibold">{texto}</p><Button variant="outline" className="vivo-tecla h-12 text-base" onClick={tentar}>Tentar de novo</Button></div>
);
export const Voltar = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button type="button" className="ent-link -ml-1.5 pr-3" onClick={onClick}><ChevronLeft aria-hidden className="h-5 w-5" />{children}</button>;
/** Linha que se toca para fazer algo, dentro de um bloco. */
export const Acao = ({ children, detalhe, espera, onClick }: { children: ReactNode; detalhe?: ReactNode; espera?: boolean; onClick: () => void }) => (
  <button type="button" disabled={espera} className="ent-ln !min-h-[52px] first:border-t-0 disabled:opacity-60" onClick={onClick}><span className="min-w-0 flex-1"><span className="ent-link !min-h-0">{children}{espera ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <ChevronRight aria-hidden className="h-5 w-5" />}</span>{detalhe && <span className="block text-[15px] leading-snug text-foreground/75">{detalhe}</span>}</span></button>
);
export const Dados = ({ l }: { l: [string, ReactNode][] }) => <dl className="ent-dados">{l.filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false).map(([t, v]) => <div key={t}><dt className="shrink-0">{t}</dt><dd>{v}</dd></div>)}</dl>;
