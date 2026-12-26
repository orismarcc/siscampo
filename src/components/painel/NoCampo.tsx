import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ChevronDown, GripVertical, Navigation, Wrench } from 'lucide-react';
import { ServiceDetailView } from '@/components/ServiceDetailView';
import { StatusMenu } from '@/components/StatusMenu';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useOperators } from '@/hooks/useOperatorData';
import { useCampo, type ResumoPainel } from '@/hooks/usePainel';
import { useUpdateService, useUpdateServicePositions } from '@/hooks/useSupabaseData';
import { desde, quemEstaNoCampo } from '@/lib/painel';
import { jaPagou } from '@/lib/damUtils';
import { cn } from '@/lib/utils';
import { CancelarAtendimento, FinalizarAtendimento } from './DialogosAtendimento';

/** Um atendimento da fila: segura pela alça para mudar a ordem, toca no nome para ver tudo. */
function ItemDaFila({ servico: s, ver, situacao }: { servico: any; ver: () => void; situacao: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const horas = Number(s.worked_hours) || 0;
  const marcado = s.appointment_date ? s.appointment_date.substring(0, 10).split('-').reverse().slice(0, 2).join('/') : '';
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn('flex items-start rounded-lg border bg-card', isDragging && 'relative z-10 shadow-lg ring-2 ring-primary/30')}>
      <button type="button" {...attributes} {...listeners} aria-label={`Mudar a ordem de ${s.producers?.name ?? 'produtor'}`} className="flex h-11 w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
      <div className="min-w-0 flex-1 py-2 pr-3">
        <button type="button" onClick={ver} className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="block truncate font-semibold">{s.producers?.name ?? 'Produtor'}</span>
          <span className="block text-sm text-muted-foreground">{[s.demand_types?.name, horas > 0 && `${horas.toLocaleString('pt-BR')} h`, s.settlements?.name].filter(Boolean).join(' · ')}</span>
        </button>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm">{situacao}{marcado && <span>Marcado para {marcado}</span>}{!jaPagou(s) && <span className="text-amber-800 dark:text-amber-300">DAM não paga</span>}</div>
      </div>
    </div>
  );
}

/** Quem está em execução, a fila de cada operador e quem está com a fila vazia. */
export function NoCampo({ ids, manutencoes }: { ids: string[]; manutencoes: ResumoPainel['manutencoes'] }) {
  const navigate = useNavigate();
  const campo = useCampo(ids);
  const { data: operadores, isError: erroOperadores } = useOperators();
  const gravar = useUpdateService();
  const ordenar = useUpdateServicePositions();
  const [aberta, setAberta] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [finalizar, setFinalizar] = useState<any | null>(null);
  const [cancelar, setCancelar] = useState<any | null>(null);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const { execucao, filas, livres } = useMemo(() => quemEstaNoCampo(campo.data ?? [], operadores ?? []), [campo.data, operadores]);
  const nomeDe = (s: any) => (s.operator_id ? operadores?.find((o) => o.id === s.operator_id)?.name ?? s.operador?.name ?? 'Operador' : 'Sem operador');
  const naFila = filas.reduce((t, f) => t + f.itens.length, 0);
  const servico = campo.data?.find((s) => s.id === detalhe);
  const mudar = (id: string, status: string) => gravar.mutate({ id, status, completed_at: null, cancellation_reason: null });
  const situacaoDe = (s: any) => <StatusMenu className="min-h-9" status={s.status} onChange={(st) => mudar(s.id, st)} onFinalize={() => setFinalizar(s)} onCancel={() => setCancelar(s)} />;
  const soltar = (itens: any[]) => ({ active, over }: DragEndEvent) => {
    const de = itens.findIndex((s) => s.id === active.id), para = itens.findIndex((s) => s.id === over?.id);
    if (de < 0 || para < 0 || de === para) return;
    ordenar.mutate(arrayMove(itens, de, para).map((s, i) => ({ id: s.id, position: i + 1 })));
  };

  return (
    <section aria-labelledby="no-campo" className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <h2 id="no-campo" className="flex-1 text-lg font-bold tracking-tight">No campo agora</h2>
        {campo.data && execucao.length > 0 && <span className="rounded-md bg-blue-100 px-2 py-1 text-sm font-semibold text-blue-800 dark:bg-blue-500/20 dark:text-blue-200">{execucao.length} em execução</span>}
      </div>

      {campo.isError && !campo.data ? (
        <p role="alert" className="mt-3 text-sm">Não foi possível ver quem está no campo. <button type="button" className="font-semibold text-primary underline" onClick={() => campo.refetch()}>Tentar de novo</button></p>
      ) : !campo.data ? (
        <div className="mt-4 space-y-3" aria-label="Carregando o campo"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
      ) : (
        <>
          {execucao.length === 0 && <p className="mt-2 text-muted-foreground">Nenhum atendimento em execução. Aparece aqui quando o operador inicia pelo celular.</p>}
          <ul className="divide-y">
            {execucao.map((s, i) => (
              <li key={s.id} className="vivo-entra flex items-start gap-3 py-3" style={{ '--i': i } as React.CSSProperties}>
                <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-blue-600 text-blue-600 ring-4 ring-blue-100 vivo-pulso [--pulso:2.4] dark:ring-blue-500/25" aria-hidden />
                <div className="min-w-0 flex-1">
                  <button type="button" className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setDetalhe(s.id)}>
                    <span className="flex items-baseline gap-2"><span className="min-w-0 flex-1 truncate font-semibold">{nomeDe(s)}</span><span className="shrink-0 text-sm text-muted-foreground">{desde(s.started_at)}</span></span>
                    <span className="block truncate text-sm">{s.producers?.name ?? 'Produtor'}</span>
                    <span className="block truncate text-sm text-muted-foreground">{[s.demand_types?.name, s.settlements?.name].filter(Boolean).join(' · ')}</span>
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4">
                    {situacaoDe(s)}
                    {!jaPagou(s) && <span className="text-sm text-amber-800 dark:text-amber-300">DAM não paga</span>}
                    {s.latitude && s.longitude && (
                      <a href={`https://www.google.com/maps?q=${s.latitude},${s.longitude}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-primary hover:underline"><Navigation className="h-4 w-4" aria-hidden />Ver no mapa</a>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {manutencoes.map((m) => (
            <Link key={m.id} to="/frota?aba=manutencoes" className="mt-2 flex items-center gap-3 rounded-lg bg-amber-100/80 p-3 text-sm text-amber-950 transition-colors hover:bg-amber-100 dark:bg-amber-500/15 dark:text-amber-100">
              <Wrench className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.maquina ?? 'Máquina'} em manutenção</span><span className="block truncate">{[m.descricao, desde(m.desde)].filter(Boolean).join(', ')}</span></span>
            </Link>
          ))}

          <div className="mt-5 flex items-center gap-2">
            <h3 className="flex-1 font-semibold">Próximos</h3>
            {naFila > 0 && <span className="rounded-md bg-violet-100 px-2 py-1 text-sm font-semibold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{naFila} na fila</span>}
          </div>
          <ul className="divide-y">
            {filas.map((f, i) => (
              <li key={f.id || 'sem'} className="vivo-entra" style={{ '--i': i + 2 } as React.CSSProperties}>
                <button type="button" aria-expanded={aberta === f.id} onClick={() => setAberta((v) => (v === f.id ? null : f.id))}
                  className="flex min-h-11 w-full items-center gap-3 rounded text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="min-w-0 flex-1 truncate">{f.nome}</span><span className="font-bold tabular-nums">{f.itens.length}</span>
                  <ChevronDown className={cn('h-4 w-4 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none', aberta === f.id && 'rotate-180')} aria-hidden />
                </button>
                {aberta === f.id && (
                  <div className="pb-3 animate-in fade-in-0 slide-in-from-top-1 duration-200 motion-reduce:animate-none">
                    <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={soltar(f.itens)}>
                      <SortableContext items={f.itens.map((s) => s.id)} strategy={verticalListSortingStrategy}>
                        <div className="space-y-1.5">
                          {f.itens.map((s) => (
                            <ItemDaFila key={s.id} servico={s} ver={() => setDetalhe(s.id)} situacao={situacaoDe(s)} />
                          ))}
                        </div>
                      </SortableContext>
                    </DndContext>
                    {f.itens.length > 1 && <p className="mt-1.5 text-sm text-muted-foreground">Arraste para mudar a ordem.</p>}
                  </div>
                )}
              </li>
            ))}
            {livres.map((nome) => (
              <li key={nome} className="flex min-h-11 items-center gap-3"><span className="min-w-0 flex-1 truncate">{nome}</span><span className="rounded-md bg-amber-200/70 px-2 py-1 text-sm font-semibold text-amber-950 dark:bg-amber-500/20 dark:text-amber-200">Fila vazia</span></li>
            ))}
          </ul>
          {erroOperadores && <p role="alert" className="mt-2 text-sm text-destructive">Não foi possível ver os operadores sem fila.</p>}
        </>
      )}

      <Sheet open={!!servico} onOpenChange={(v) => { if (!v) setDetalhe(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader><SheetTitle>{servico?.producers?.name ?? 'Atendimento'}</SheetTitle></SheetHeader>
          {servico && (
            <ServiceDetailView service={servico} onEdit={() => navigate(`/services?detail=${servico.id}`)}
              onFinalize={() => { setDetalhe(null); setFinalizar(servico); }} onCancel={() => { setDetalhe(null); setCancelar(servico); }} />
          )}
        </SheetContent>
      </Sheet>
      <FinalizarAtendimento servico={finalizar} fechar={() => setFinalizar(null)} />
      <CancelarAtendimento servico={cancelar} fechar={() => setCancelar(null)} />
    </section>
  );
}
