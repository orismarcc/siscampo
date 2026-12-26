import { useEffect, useState } from 'react';
import { Paperclip, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useNovos } from '@/components/vivo';
import { useDamsLista, type ItemDam } from '@/hooks/useDams';
import { dataCurta, dinheiro } from '@/lib/dams';
import { MESES } from '@/lib/painel';
import { cn } from '@/lib/utils';

function Linha({ i, ordem, nova, comAno, devolvido, abrir }: { i: ItemDam; ordem: number; nova?: boolean; comAno: boolean; devolvido?: boolean; abrir: (i: ItemDam) => void }) {
  const servico = [i.tipo, i.lugar].filter(Boolean).join(', ');
  const classe = 'flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-muted sm:min-h-12 sm:gap-4';
  const conteudo = (<>
        <span className={cn('hidden shrink-0 tabular-nums text-muted-foreground sm:block', comAno ? 'w-24' : 'w-12')}>{dataCurta(i.dia, comAno)}</span>
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4">
          <span className="block truncate font-semibold sm:w-48 sm:shrink-0">{i.produtor ?? 'Sem nome'}</span>
          <span className="block truncate text-sm text-muted-foreground sm:text-[15px]"><span className="sm:hidden">{dataCurta(i.dia, comAno)}, </span>{servico}</span>
        </span>
        <span className={cn('shrink-0 text-right font-semibold tabular-nums whitespace-nowrap sm:w-32', devolvido && 'text-red-800 dark:text-red-300')}>{i.valor ? `${devolvido ? '−' : ''}${dinheiro(i.valor)}` : 'Sem valor'}</span>
  </>);
  return (
    <li className={cn('vivo-linha group flex items-center border-b last:border-b-0', nova ? 'vivo-nova' : 'vivo-entra')} style={{ '--i': ordem } as React.CSSProperties}>
      {devolvido ? <Link to={`/services?detail=${i.id}`} className={classe}>{conteudo}</Link> : <button type="button" onClick={() => abrir(i)} className={classe}>{conteudo}</button>}
      {!devolvido && (i.comprovante
        ? <a href={i.comprovante} target="_blank" rel="noopener noreferrer" aria-label={`Comprovante de ${i.produtor}`} className="flex min-h-12 shrink-0 items-center gap-1.5 rounded px-3 text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:w-36"><Paperclip className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110 motion-reduce:transition-none" aria-hidden /><span className="hidden sm:inline">Comprovante</span></a>
        : <button type="button" onClick={() => abrir(i)} aria-label={`Anexar comprovante de ${i.produtor}`} className="flex min-h-12 shrink-0 items-center gap-1.5 rounded px-3 text-sm text-amber-800 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:text-amber-300 sm:w-36"><Paperclip className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110 motion-reduce:transition-none" aria-hidden /><span className="sm:hidden">Falta</span><span className="hidden sm:inline">Anexar</span></button>)}
      {devolvido && <span className="hidden w-36 shrink-0 sm:block" aria-hidden />}
    </li>
  );
}

/** Quem pagou no mês escolhido; a busca procura em todos os meses. */
export function QuemPagou({ ano, mes, devolucoes, abrir }: { ano: number; mes: number; devolucoes: number; abrir: (i: ItemDam) => void }) {
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState('');
  useEffect(() => { const t = setTimeout(() => setBusca(texto.trim()), 300); return () => clearTimeout(t); }, [texto]);
  const pagos = useDamsLista('pagos', busca ? { busca } : { ano, mes: mes + 1 });
  // Pagamento que acabou de entrar na lista aberta fica em destaque por um instante.
  const chave = busca ? `busca ${busca}` : `${ano}-${mes}`;
  const novos = useNovos(pagos.isPlaceholderData || pagos.isPending ? [] : pagos.itens.map((i) => i.id), chave);
  const devolvidos = useDamsLista('devolvidos', { ano, mes: mes + 1 }, !busca && devolucoes > 0);

  return (
    <section aria-labelledby="quem-pagou">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <h2 id="quem-pagou" className="flex-1 text-lg font-bold tracking-tight">{busca ? 'Pagamentos encontrados' : `Quem pagou em ${MESES[mes]}`}<span className="ml-2 font-normal text-muted-foreground tabular-nums">{pagos.isPending ? '' : pagos.total}</span></h2>
        <div className="relative sm:w-80">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar em todos os meses" aria-label="Buscar quem pagou, por nome ou CPF" className="h-12 bg-card pl-10 text-base" />
        </div>
      </div>
      {pagos.isError && <div role="alert" className="mb-3 rounded-xl border bg-card p-4 text-center"><p>{pagos.itens.length ? 'Sem conexão: esta é a última lista carregada.' : 'Não foi possível carregar a lista.'}</p><Button variant="outline" className="mt-2 h-11" onClick={() => pagos.refetch()}>Tentar de novo</Button></div>}
      {pagos.isPending && !pagos.isError && <Skeleton className="h-72 rounded-xl" role="status" aria-label="Carregando" />}
      {!pagos.isPending && !pagos.isError && !pagos.total && (
        <p className="rounded-xl border bg-card px-4 py-8 text-center text-muted-foreground">{busca ? `Nenhum pagamento de "${busca}". Veja também em A receber.` : `Nenhum pagamento em ${MESES[mes]} de ${ano}.`}</p>
      )}
      {pagos.itens.length > 0 && (
        <ul key={chave} className={cn('overflow-hidden rounded-xl border bg-card transition-opacity', pagos.isPlaceholderData && 'opacity-60')}>
          {pagos.itens.map((i, n) => <Linha key={i.id} i={i} ordem={n} nova={novos.has(i.id)} comAno={!!busca} abrir={abrir} />)}
          {pagos.hasNextPage && <li><Button variant="ghost" className="h-12 w-full rounded-none text-primary" disabled={pagos.isFetchingNextPage} onClick={() => pagos.fetchNextPage()}>{pagos.isFetchingNextPage ? 'Carregando…' : `Mostrar mais (faltam ${pagos.total - pagos.itens.length})`}</Button></li>}
        </ul>
      )}
      {!busca && devolucoes > 0 && devolvidos.itens.length > 0 && (<>
        <h3 className="mb-2 mt-6 text-base font-bold">Devolvidos em {MESES[mes]}<span className="ml-2 font-normal text-muted-foreground tabular-nums">{devolvidos.total}</span></h3>
        <ul className="overflow-hidden rounded-xl border bg-card">
          {devolvidos.itens.map((i, n) => <Linha key={i.id} i={i} ordem={n} comAno={false} devolvido abrir={abrir} />)}
          {devolvidos.hasNextPage && <li><Button variant="ghost" className="h-12 w-full" onClick={() => devolvidos.fetchNextPage()}>Mostrar mais</Button></li>}
        </ul>
      </>)}
    </section>
  );
}
