import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ClipboardList, FileDown, Layers, Loader2, MessageCircle, Pencil, Tractor, Users2 } from 'lucide-react';
import { Casas, NumeroVivo } from '@/components/vivo';
import { Skeleton } from '@/components/ui/skeleton';
import { useFaltam } from '@/hooks/useAssentamentos';
import { inteiro } from '@/lib/analises';
import { caminho, falta, haQuanto, type Lugar } from '@/lib/assentamentos';
import { paraWhatsApp } from '@/lib/colaboradores';
import { dataCurta } from '@/lib/dams';
import { cn } from '@/lib/utils';
import { Estrada } from './Estrada';

export type Acao = 'operador' | 'glebas' | 'editar' | 'relatorio';
const TECLA = 'vivo-tecla inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card px-3 text-[15px] font-semibold disabled:opacity-50';
const um = (n: number, s: string, p: string) => `${inteiro(n)} ${n === 1 ? s : p}`;

/** Quem do lugar ainda não teve serviço, em partes: primeiro quem já pediu. */
export function QuemFalta({ l, voltar }: { l: Lugar; voltar: () => void }) {
  const { data, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } = useFaltam(l.id), topo = useRef<HTMLButtonElement>(null);
  useEffect(() => { topo.current?.focus({ preventScroll: true }); topo.current?.closest('.overflow-y-auto')?.scrollTo?.({ top: 0 }); }, []);
  const gente = data?.pages.flatMap((p) => p.lista) ?? [], { total = 0, pediram = 0 } = data?.pages[0] ?? {};
  return (
    <div className="ass-troca">
      <button ref={topo} type="button" onClick={voltar} className={TECLA}><ArrowLeft aria-hidden className="h-5 w-5" />Voltar</button>
      <h3 className="mt-4 text-lg font-bold">Quem falta atender{data && ` (${inteiro(total)})`}</h3>
      {!!total && <p className="mb-3 text-foreground/75">{pediram ? `${um(pediram, 'já fez pedido', 'já fizeram pedido')}. O mais antigo vem primeiro.` : 'Ninguém daqui fez pedido ainda.'}</p>}
      {isError && !gente.length ? <p role="alert" className="py-3">Não foi possível carregar a lista. <button type="button" className="min-h-11 font-semibold underline" onClick={() => refetch()}>Tentar de novo</button></p>
        : !data ? <div role="status" aria-label="Carregando quem falta" className="mt-3 space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        : !gente.length ? <p className="mt-3 rounded-xl border-[1.5px] border-dashed p-5 text-center text-foreground/75">Todos os produtores daqui já foram atendidos.</p> : (
          <ul className="overflow-hidden rounded-xl border-[1.5px]">{gente.map((p) => {
            const zap = paraWhatsApp(p.telefone);
            return (
              <li key={p.id} className="flex min-h-[64px] items-center gap-3 px-3.5 py-2 [&+li]:border-t-[1.5px]">
                <span className="min-w-0 flex-1"><span className="block break-words font-semibold leading-snug">{p.nome}</span>
                  <span className="block text-sm text-foreground/75">{[p.execucao ? 'Sendo atendido agora' : p.pedido ? `Pediu ${haQuanto(p.pedido)}` : 'Ainda não pediu', p.entrega && 'já recebeu entrega', p.gleba].filter(Boolean).join(', ')}</span></span>
                {zap && <a href={`https://wa.me/${zap}`} target="_blank" rel="noreferrer" aria-label={`Chamar ${p.nome} no WhatsApp`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border-[1.5px]"><MessageCircle aria-hidden className="h-5 w-5 text-primary" /></a>}
              </li>);
          })}</ul>)}
      {hasNextPage && <button type="button" className={cn(TECLA, 'mt-3 w-full')} disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage && <Loader2 aria-hidden className="h-5 w-5 animate-spin" />}{isError ? 'Tentar de novo' : `Mostrar mais (faltam ${inteiro(total - gente.length)})`}</button>}
    </div>
  );
}

/** Tudo de um lugar: até onde já se chegou, os botões e os dados. */
export function Ficha({ l, agir, verFaltam, gerando }: { l: Lugar; agir: (a: Acao) => void; verFaltam: () => void; gerando: boolean }) {
  const ir = useNavigate(), resta = falta(l), [tudo, setTudo] = useState(false);
  const servicos = l.tipos.filter((t) => t.feitos > 0), maior = Math.max(1, ...servicos.map((t) => t.feitos)), vistos = tudo || servicos.length <= 6 ? servicos : servicos.slice(0, 5);
  const dados: [string, ReactNode][] = ([
    ['Quem atende', l.operadores.join(', ') || 'Ninguém ainda'], ['Glebas', l.glebas.join(', ') || 'Nenhuma'],
    ['Último serviço', l.ultimo ? `${dataCurta(l.ultimo)}, ${haQuanto(l.ultimo)}` : 'Ainda não houve'], ['Pedido mais antigo', l.desde && `${dataCurta(l.desde)}, ${haQuanto(l.desde)}`],
    ['Em execução', l.execucao > 0 && inteiro(l.execucao)], ['Patrulha mecanizada', l.patrulha > 0 && um(l.patrulha, 'finalizado', 'finalizados')],
    ['Entregas', l.entregas > 0 && `${um(l.entregas, 'feita', 'feitas')}${l.so_entrega ? `. ${um(l.so_entrega, 'produtor só recebeu entrega', 'produtores só receberam entrega')}, sem nenhum serviço` : ''}`],
  ] as [string, ReactNode][]).filter(([, v]) => v);
  return (
    <div>
      <div className="pt-4"><Estrada ate={caminho(l)} /></div>
      <Casas className="mt-3 [&>*]:!flex-[1_1_96px]">
        <p className="px-3 py-2.5"><b className="block text-[25px] leading-tight tracking-tight"><NumeroVivo texto={inteiro(l.atendidos)} /></b><span className="block text-sm leading-tight">de {um(l.produtores, 'produtor atendido', 'produtores atendidos')}</span></p>
        <p className="px-3 py-2.5"><b className="block text-[25px] leading-tight tracking-tight"><NumeroVivo texto={inteiro(l.esperando)} /></b><span className="block text-sm leading-tight">{l.esperando === 1 ? 'pedido esperando' : 'pedidos esperando'}</span></p>
        <p className="px-3 py-2.5"><b className="block text-[25px] leading-tight tracking-tight"><NumeroVivo texto={inteiro(l.feitos)} /></b><span className="block text-sm leading-tight">{l.feitos === 1 ? 'serviço feito' : 'serviços feitos'}</span></p>
      </Casas>
      {!l.operadores.length && <p data-tom="ambar" className="mt-3 flex gap-2 rounded-xl border-[1.5px] border-[hsl(var(--c)/.5)] bg-[hsl(var(--c)/.09)] p-3 font-semibold"><AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />Nenhum operador atende este lugar.</p>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {resta > 0 ? <button type="button" onClick={verFaltam} className={cn(TECLA, 'col-span-2 border-primary bg-primary text-base text-primary-foreground')}>Ver quem falta atender ({inteiro(resta)})</button>
          : l.produtores > 0 && <p className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-primary/10 p-3 font-semibold"><CheckCircle2 aria-hidden className="h-5 w-5 text-primary" />Todos já foram atendidos</p>}
        <button type="button" className={TECLA} onClick={() => ir(`/services?assentamento=${l.id}&grupo=todos`)}><ClipboardList aria-hidden className="h-5 w-5 shrink-0" />Atendimentos</button>
        <button type="button" className={TECLA} onClick={() => ir(`/producers?assentamento=${l.id}`)}><Users2 aria-hidden className="h-5 w-5 shrink-0" />Produtores</button>
        <button type="button" className={TECLA} onClick={() => agir('operador')}><Tractor aria-hidden className="h-5 w-5 shrink-0" />Operador</button>
        <button type="button" className={TECLA} disabled={gerando} onClick={() => agir('relatorio')}>{gerando ? <Loader2 aria-hidden className="h-5 w-5 shrink-0 animate-spin" /> : <FileDown aria-hidden className="gesto-desce h-5 w-5 shrink-0" />}Relatório</button>
        <button type="button" className={TECLA} onClick={() => agir('glebas')}><Layers aria-hidden className="h-5 w-5 shrink-0" />Glebas</button>
        <button type="button" className={TECLA} onClick={() => agir('editar')}><Pencil aria-hidden className="h-5 w-5 shrink-0" />Editar</button>
      </div>
      <dl className="mt-4 rounded-xl border-[1.5px]">{dados.map(([k, v]) => <div key={k} className="grid grid-cols-[116px_minmax(0,1fr)] gap-3 px-3.5 py-2.5 [&+div]:border-t-[1.5px]"><dt className="text-foreground/75">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>
      {servicos.length > 0 && <>
        <h3 className="mb-2 mt-5 text-[17px] font-bold">Serviços feitos aqui</h3>
        <ul className="space-y-2.5">{vistos.map((t, i) => <li key={t.nome} className="ass-serv" style={{ '--i': i } as CSSProperties}><span className="break-words">{t.nome}</span><b className="tabular-nums">{inteiro(t.feitos)}</b><i aria-hidden style={{ width: `${(t.feitos / maior) * 100}%` }} /></li>)}</ul>
        {vistos.length < servicos.length && <button type="button" className={cn(TECLA, 'mt-3 w-full')} onClick={() => setTudo(true)}>Ver todos os {servicos.length}</button>}
      </>}
    </div>
  );
}
