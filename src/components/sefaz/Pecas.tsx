import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { useVisto } from '@/components/vivo';
import { TIPOS, horaDo, type Atendimento } from '@/lib/sefaz';
import { dataCurta } from '@/lib/dams';

export const Ver = ({ children }: { children: ReactNode }) => <span className="sef-ver">{children}<ChevronRight aria-hidden className="h-5 w-5" /></span>;
export const Etiqueta = ({ tipo }: { tipo: string }) => <span className="sef-tag" data-c={TIPOS.indexOf(tipo as never)}>{tipo}</span>;

export interface Coluna { id: string; n: number; antes?: number; nome: ReactNode; descricao: string; vazia?: boolean }
/** Colunas que se tocam. O ano anterior é a segunda coluna, mais clara. */
export function Colunas({ l, escolhida, escolher, altura = 84 }: { l: Coluna[]; escolhida?: string; escolher: (id: string) => void; altura?: number }) {
  const [cresceu, setCresceu] = useState(false), visto = useVisto(), maior = Math.max(1, ...l.flatMap((c) => [c.n, c.antes ?? 0])), tem = l.some((c) => c.antes);
  useEffect(() => { if (!visto) return; const t = requestAnimationFrame(() => setCresceu(true)); return () => cancelAnimationFrame(t); }, [visto]);
  const alto = (n: number) => (cresceu ? Math.max(n ? 4 : 2, (n / maior) * altura) : 0);
  return (
    <div className="sef-cols" style={{ '--q': l.length, '--h': `${altura}px` } as CSSProperties}>
      {l.map((c, i) => (
        <button key={c.id} type="button" disabled={c.vazia} aria-pressed={escolhida === undefined ? undefined : c.id === escolhida} aria-label={c.descricao} onClick={() => escolher(c.id)} style={{ '--i': i } as CSSProperties}>
          <span aria-hidden className="sef-col"><b>{c.vazia ? '' : c.n}</b><span>{tem && <i className="antes" style={{ height: alto(c.antes ?? 0) }} />}<i style={{ height: alto(c.n) }} /></span></span>
          <span aria-hidden className="sef-nome">{c.nome}</span>
        </button>
      ))}
    </div>
  );
}

/** Os atendimentos, um por linha. `data`: mostra o dia no lugar da hora. */
export function Linhas({ l, data, novos, abrir }: { l: Atendimento[]; data?: boolean; novos: string[]; abrir: (a: Atendimento, de: HTMLElement) => void }) {
  return (
    <ul className="sef-lst">
      {l.map((a) => { const quando = data ? dataCurta(a.dia, false) : horaDo(a); return (
        <li key={a.id}><button type="button" className={novos.includes(a.id) ? 'novo' : undefined} onClick={(e) => abrir(a, e.currentTarget)}>
          {quando && <span className="sef-h">{quando}</span>}
          <span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{a.nome}</strong>{a.lugar && <span className="block text-[15px] text-foreground/75">{a.lugar}</span>}<span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1"><Etiqueta tipo={a.tipo} />{a.nota && <span className="min-w-0 break-words text-[15px] text-foreground/75">{a.nota}</span>}</span></span>
          <Ver>Abrir</Ver>
        </button></li>); })}
    </ul>
  );
}
