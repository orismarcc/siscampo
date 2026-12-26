import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { NumeroVivo } from '@/components/vivo';
import type { LugarEsperando } from '@/hooks/usePainel';

const PRIMEIROS = 5;

/** Quantos já pagaram em cada lugar e quem faz o serviço lá. */
export function OndeEsperam({ lugares }: { lugares: LugarEsperando[] }) {
  const [todos, setTodos] = useState(false);
  const [cresceu, setCresceu] = useState(false);
  useEffect(() => { const t = requestAnimationFrame(() => setCresceu(true)); return () => cancelAnimationFrame(t); }, []);
  if (!lugares.length) return null;
  const maior = lugares[0].total;
  return (
    <section aria-labelledby="onde-esperam">
      <div className="mb-1 flex items-end gap-3">
        <h2 id="onde-esperam" className="flex-1 text-lg font-bold tracking-tight">Onde esperam a máquina</h2>
        <span className="w-[8.5rem] text-sm text-muted-foreground sm:w-40">Quem atende lá</span>
      </div>
      <ul>
        {(todos ? lugares : lugares.slice(0, PRIMEIROS)).map((l, i) => {
          const linha = (
            <>
              <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-3">
                <span className="block truncate sm:w-40 sm:shrink-0">{l.nome ?? 'Sem assentamento'}</span>
                <span className="mt-1 block h-2.5 sm:mt-0 sm:h-4 sm:flex-1">
                  <span className="block h-full rounded-r bg-amber-500 transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: cresceu ? `${(l.total / maior) * 100}%` : 0, transitionDelay: `${i * 50}ms` }} />
                </span>
              </span>
              <span className="w-8 shrink-0 text-right font-bold"><NumeroVivo texto={String(l.total)} /></span>
            </>
          );
          const classe = 'flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring';
          return (
            <li key={l.id ?? 'sem'} className="vivo-entra flex items-center gap-3" style={{ '--i': i } as React.CSSProperties}>
              {l.id ? <Link to={`/services?assentamento=${l.id}`} aria-label={`${l.nome}: ${l.total} esperando`} className={`${classe} transition-colors hover:bg-muted/70`}>{linha}</Link> : <span className={classe}>{linha}</span>}
              <span className="w-[8.5rem] shrink-0 text-sm sm:w-40">
                {l.operadores.length > 0
                  ? <span className="block truncate" title={l.operadores.join(', ')}>{l.operadores[0]}{l.operadores.length > 1 && ` e mais ${l.operadores.length - 1}`}</span>
                  : l.id && <Link to={`/services?assentamento=${l.id}&definir=1`} aria-label={`Ninguém atende em ${l.nome}. Definir quem atende`} title="Definir quem atende" className="inline-flex min-h-9 items-center whitespace-nowrap rounded-md bg-amber-200/70 px-2 font-semibold text-amber-950 outline-none transition-colors hover:bg-amber-200 focus-visible:ring-2 focus-visible:ring-ring dark:bg-amber-500/20 dark:text-amber-200">Ninguém atende</Link>}
              </span>
            </li>
          );
        })}
      </ul>
      {lugares.length > PRIMEIROS && (
        <button type="button" className="min-h-11 text-sm font-semibold text-primary underline-offset-4 hover:underline" onClick={() => setTodos((v) => !v)}>
          {todos ? 'Mostrar menos' : `Ver os ${lugares.length} lugares`}
        </button>
      )}
    </section>
  );
}
