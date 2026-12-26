import { useEffect, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CancelamentoRestituicaoDialog, type CancelamentoAlvo } from '@/components/CancelamentoRestituicaoDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { buscarAtendimentos } from '@/hooks/useAtendimentosPagina';
import { useDamsLista, useGravarPagamento, type ItemDam, type ListaDams, type ResumoDams } from '@/hooks/useDams';
import { useDemandTypes } from '@/hooks/useSupabaseData';
import { abrirComprovante } from '@/lib/comprovantes';
import { alvoDoCancelamento, dataCurta, diaDeHoje, diasDesde, dinheiro, erroNaData, haDias } from '@/lib/dams';
import { cn } from '@/lib/utils';
import type { PedidoDePagamento } from './JanelaPagamento';

const TEXTO: Partial<Record<ListaDams, [string, string]>> = {
  receber: ['A receber', 'Atendimentos com comunicado ou DAM e ainda sem pagamento.'],
  devolver: ['A devolver', 'Cancelados depois de pagar. O dinheiro ainda conta no recebido até a devolução.'],
  confirmar: ['Para confirmar', 'O Coordenador informou o pagamento. Só vale depois que você confirmar.'],
  posto: ['Pago no posto', 'Combustível pago direto no posto, sem DAM. Não soma nem subtrai no recebido.'],
  data_errada: ['Com a data errada', 'Estes pagamentos não entram em nenhum mês até a data ser corrigida.'],
};
const servicoDe = (i: ItemDam) => [i.tipo, i.lugar].filter(Boolean).join(', ');

/** Cancelado, Ofício, Devolvido: em que passo a devolução está. */
function Passos({ i }: { i: ItemDam }) {
  const feitos = i.oficio ? 2 : 1;
  return (
    <ol className="mt-2 flex gap-1.5 text-xs" aria-label="Andamento da devolução">
      {['Cancelado', i.oficio ? `Ofício ${i.oficio}` : 'Ofício', 'Devolvido'].map((p, n) => (
        <li key={p} className={cn('flex-1 border-t-4 pt-1', n < feitos ? 'border-primary font-semibold' : 'border-muted text-muted-foreground')}>{p}{n < feitos && <span className="sr-only"> (feito)</span>}</li>
      ))}
    </ol>
  );
}

/** A lista de uma linha do "Fora do extrato", com a ação de cada um. */
export function ListaDoExtrato({ lista, ano, resumo, pagar, fechar }: {
  lista: ListaDams | null; ano: number; resumo: ResumoDams; pagar: (p: PedidoDePagamento) => void; fechar: () => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { data: tipos = [] } = useDemandTypes();
  const { devolvido } = useGravarPagamento();
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState('');
  const [oficio, setOficio] = useState<CancelamentoAlvo | null>(null), [abrindo, setAbrindo] = useState('');
  const [devolvendo, setDevolvendo] = useState<ItemDam | null>(null), [data, setData] = useState(''), [salvando, setSalvando] = useState(false);
  useEffect(() => { setTexto(''); setBusca(''); }, [lista]);
  useEffect(() => { const t = setTimeout(() => setBusca(texto.trim()), 300); return () => clearTimeout(t); }, [texto]);
  const q = useDamsLista(lista ?? 'receber', { busca, ...(lista === 'posto' ? { ano } : {}) }, !!lista);
  const [titulo, explica] = TEXTO[lista ?? 'receber'] ?? ['', ''];

  const fazerOficio = async (i: ItemDam) => {
    setAbrindo(i.id);
    try {
      const { servicos: [s], produtores: [p] } = await buscarAtendimentos([i.id]);
      if (!s) throw new Error();
      setOficio(alvoDoCancelamento(s, p, (tipos as any[]).find((t) => t.id === s.demand_type_id)?.category));
    } catch { toast({ title: 'Não foi possível abrir o ofício. Tente de novo.', variant: 'destructive' }); } finally { setAbrindo(''); }
  };
  const gravarDevolucao = async () => {
    if (!devolvendo || erroNaData(data)) return;
    setSalvando(true);
    try { await devolvido(devolvendo.id, data, user?.id ?? null); setDevolvendo(null); } catch { /* o aviso já apareceu */ } finally { setSalvando(false); }
  };
  const ver = (caminho: string) => abrirComprovante(caminho).catch((e: Error) => toast({ title: e.message, variant: 'destructive' }));

  const grupoDe = (i: ItemDam) => lista === 'receber' ? (i.status === 'completed' ? 'feito' : 'aberto') : lista === 'devolver' ? (i.oficio ? 'financas' : 'oficio') : '';
  const GRUPOS: Record<string, [string, string]> = {
    feito: ['Serviço feito e ainda não pago', `${resumo.receber.feitos} · ${dinheiro(resumo.receber.valor_feitos)}`],
    aberto: ['Comunicado enviado, serviço ainda não feito', `${resumo.receber.total - resumo.receber.feitos} · ${dinheiro(resumo.receber.valor - resumo.receber.valor_feitos)}`],
    oficio: ['Falta fazer o ofício', String(resumo.devolver.sem_oficio)],
    financas: ['Esperando a Finanças devolver', String(resumo.devolver.total - resumo.devolver.sem_oficio)],
  };

  const detalhe = (i: ItemDam) => {
    const dias = diasDesde(i.dia);
    if (lista === 'receber') return dias === null ? 'Sem data do comunicado' : <span className={cn(dias > 30 && 'font-semibold text-red-800 dark:text-red-300')}>{i.comunicado ? 'Comunicado' : 'DAM emitida'} {haDias(dias)}</span>;
    if (lista === 'devolver') return `Cancelado ${dias === null ? '' : haDias(dias)}${i.motivo && i.motivo.length > 2 ? `: ${i.motivo}` : ''}`;
    if (lista === 'confirmar') return `${i.revisao_do_posto ? 'Pago no posto' : 'DAM paga'}${i.dia ? ` em ${dataCurta(i.dia)}` : ''}, informado por ${i.informado_por ?? 'Coordenador'}`;
    if (lista === 'posto') return `${i.dia ? `Pago em ${dataCurta(i.dia)}` : 'Dia não anotado'}${i.posto_comprovante ? '' : ', sem comprovante'}`;
    return i.dia ? `Pago em ${dataCurta(i.dia)}` : 'Sem data';
  };
  const acao = (i: ItemDam) => {
    if (lista === 'receber') return <Button variant="outline" className="h-11" onClick={() => pagar({ modo: 'novo', item: i })}>Registrar pagamento</Button>;
    if (lista === 'devolver') return i.oficio
      ? <><Button variant="outline" className="h-11" onClick={() => { setData(diaDeHoje()); setDevolvendo(i); }}><Check className="mr-1.5 h-4 w-4" />Já foi devolvido</Button><Button variant="ghost" className="h-11 px-2 text-primary" disabled={!!abrindo} onClick={() => fazerOficio(i)}>Refazer ofício</Button></>
      : <><Button variant="outline" className="h-11" disabled={!!abrindo} onClick={() => fazerOficio(i)}>{abrindo === i.id && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Fazer o ofício</Button><Button variant="ghost" className="h-11 px-2 text-primary" onClick={() => { setData(diaDeHoje()); setDevolvendo(i); }}>Já foi devolvido</Button></>;
    if (lista === 'confirmar') return <Button variant="outline" className="h-11" onClick={() => pagar({ modo: 'confirmar', item: i, forma: i.revisao_do_posto ? 'posto' : 'dam' })}>Conferir</Button>;
    if (lista === 'posto') return <>{i.posto_comprovante && <Button variant="outline" className="h-11" onClick={() => ver(i.posto_comprovante!)}>Ver comprovante</Button>}<Button variant="ghost" className="h-11 px-2 text-primary" onClick={() => pagar({ modo: 'corrigir', item: i, forma: 'posto' })}>{i.posto_comprovante ? 'Corrigir' : 'Completar'}</Button></>;
    return <Button variant="outline" className="h-11" onClick={() => pagar({ modo: 'corrigir', item: i, forma: 'dam' })}>Corrigir a data</Button>;
  };

  let grupo = '';
  return (
    <>
      <Sheet open={!!lista} onOpenChange={(o) => { if (!o) fechar(); }}>
        <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
          <SheetHeader className="text-left"><SheetTitle className="text-xl">{titulo}{lista === 'posto' ? ` em ${ano}` : ''}</SheetTitle><SheetDescription className="text-[15px]">{explica}</SheetDescription></SheetHeader>
          <div className="relative my-4">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nome ou CPF" aria-label="Buscar nesta lista" className="h-12 pl-10 text-base" />
          </div>
          {q.isError && <div role="alert" className="py-6 text-center"><p>Não foi possível carregar a lista.</p><Button variant="outline" className="mt-2 h-11" onClick={() => q.refetch()}>Tentar de novo</Button></div>}
          {q.isPending && !q.isError && <Skeleton className="h-64 rounded-xl" role="status" aria-label="Carregando" />}
          {!q.isPending && !q.isError && !q.total && <p className="py-10 text-center text-muted-foreground">{busca ? `Ninguém com "${busca}" nesta lista.` : 'Nada aqui no momento.'}</p>}
          <ul className={cn('transition-opacity', q.isPlaceholderData && 'opacity-60')}>
            {q.itens.map((i) => {
              const g = grupoDe(i), novo = g !== grupo; grupo = g;
              return (
                <li key={`${i.id}-${lista}`} className="border-b py-3 last:border-b-0">
                  {novo && g && <h3 className="mb-3 flex items-baseline justify-between gap-3 rounded-lg bg-muted px-3 py-2 text-[15px] font-bold"><span>{GRUPOS[g][0]}</span>{!busca && <span className="shrink-0 font-semibold tabular-nums">{GRUPOS[g][1]}</span>}</h3>}
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <Link to={`/services?detail=${i.id}`} className="block font-semibold underline-offset-4 hover:underline">{i.produtor ?? 'Sem nome'}</Link>
                      <p className="text-sm text-muted-foreground">{servicoDe(i)}</p>
                      <p className="text-sm">{detalhe(i)}</p>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums">{i.valor ? dinheiro(i.valor) : 'Sem valor'}</span>
                  </div>
                  {lista === 'devolver' && <Passos i={i} />}
                  <div className="mt-2 flex flex-wrap gap-x-2">{acao(i)}</div>
                </li>
              );
            })}
          </ul>
          {q.hasNextPage && <Button variant="ghost" className="mt-2 h-12 shrink-0 text-primary" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>{q.isFetchingNextPage ? 'Carregando…' : `Mostrar mais (faltam ${q.total - q.itens.length})`}</Button>}
        </SheetContent>
      </Sheet>

      <Dialog open={!!devolvendo} onOpenChange={(o) => { if (!o && !salvando) setDevolvendo(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>O dinheiro já foi devolvido?</DialogTitle>
            <DialogDescription className="text-[15px]">{dinheiro(devolvendo?.valor)} para {devolvendo?.produtor}. O valor sai do recebido no mês da devolução. {!devolvendo?.oficio && 'Este ainda não tem ofício no sistema. '}Dá para desfazer na ficha do atendimento.</DialogDescription></DialogHeader>
          <div><Label htmlFor="devolvido-em">Devolvido em</Label><Input id="devolvido-em" type="date" min="2020-01-01" max={diaDeHoje()} value={data} onChange={(e) => setData(e.target.value)} className="mt-1 h-12 text-base" />
            {erroNaData(data) && <p className="mt-1 text-sm text-destructive">{erroNaData(data)}</p>}</div>
          <Button size="lg" className="h-12 text-base" disabled={salvando || !!erroNaData(data)} onClick={gravarDevolucao}>{salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Sim, foi devolvido</Button>
          <Button variant="ghost" className="h-11" disabled={salvando} onClick={() => setDevolvendo(null)}>Voltar</Button>
        </DialogContent>
      </Dialog>
      <CancelamentoRestituicaoDialog alvo={oficio} modo="oficio" podeGerarOficio onClose={() => setOficio(null)} />
    </>
  );
}
