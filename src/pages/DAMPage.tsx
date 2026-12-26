import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { FileText, Loader2, MoreHorizontal, Plus } from 'lucide-react';
import { ForaDoExtrato } from '@/components/dams/ForaDoExtrato';
import { JanelaPagamento, type PedidoDePagamento } from '@/components/dams/JanelaPagamento';
import { ListaDoExtrato } from '@/components/dams/ListaDoExtrato';
import { QuemPagou } from '@/components/dams/QuemPagou';
import { RecebidoNoMes } from '@/components/dams/RecebidoNoMes';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { voarAte } from '@/components/vivo';
import { useToast } from '@/hooks/use-toast';
import { buscarListaInteira, useDamsResumo, type ListaDams } from '@/hooks/useDams';
import { dinheiro, mesInicial } from '@/lib/dams';
import { MESES } from '@/lib/painel';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const DAMsAntiga = telaSobDemanda(() => import('@/pages/DAMsAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:dams';

function DAMs({ usarAntiga }: { usarAntiga: () => void }) {
  const { toast } = useToast();
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual), [escolhido, setEscolhido] = useState<number | null>(null);
  const [lista, setLista] = useState<ListaDams | null>(null), [pedido, setPedido] = useState<PedidoDePagamento | null>(null);
  const [gerando, setGerando] = useState(false);
  const { data, isError, refetch, isPlaceholderData } = useDamsResumo(ano);
  useEffect(() => setEscolhido(null), [ano]);
  // Enquanto o ano novo não chega, a tela continua mostrando o anterior por inteiro.
  const anoNaTela = data?.ano ?? ano, mes = data ? escolhido ?? mesInicial(anoNaTela, data.meses) : 0;

  const extrato = async (soOMes: boolean) => {
    setGerando(true);
    try {
      const filtro = { ano: anoNaTela, ...(soOMes ? { mes: mes + 1 } : {}) };
      const [pagos, devolvidos, { baixarExtrato }] = await Promise.all([buscarListaInteira('pagos', filtro), buscarListaInteira('devolvidos', filtro), import('@/lib/extratoDams')]);
      await baixarExtrato(soOMes ? `${MESES[mes][0].toUpperCase()}${MESES[mes].slice(1)} de ${anoNaTela}` : `Ano de ${anoNaTela}`, `Extrato-DAMs-${anoNaTela}${soOMes ? `-${String(mes + 1).padStart(2, '0')}` : ''}`, pagos, devolvidos);
    } catch { toast({ title: 'O extrato não foi gerado. Confira a internet e tente de novo.', variant: 'destructive' }); } finally { setGerando(false); }
  };
  // O valor sai do botão e pousa na barra do mês em que foi pago.
  const tela = useRef<HTMLDivElement>(null);
  const recebeu = (valor: number, dia: string) => {
    if (Number(dia.slice(0, 4)) !== anoNaTela) return;
    setEscolhido(Number(dia.slice(5, 7)) - 1);
    setTimeout(() => {
      const botao = [...(tela.current?.querySelectorAll('[data-registrar]') ?? [])].find((b) => (b as HTMLElement).offsetWidth > 0);
      voarAte(botao ?? null, tela.current?.querySelector('[aria-label="Recebido em DAMs"] [aria-pressed="true"] [data-barra]') ?? null, `+ ${dinheiro(valor)}`);
    }, 250);
  };
  const registrar = <><Plus className="mr-2 h-5 w-5" />Registrar pagamento</>;

  return (
    <div ref={tela} className="space-y-5">
      <header className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">DAMs</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" className="h-12 bg-card" disabled={!data || gerando}>{gerando ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <FileText className="mr-2 h-5 w-5" />}<span>Extrato<span className="hidden sm:inline"> em PDF</span></span></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => extrato(true)}>Só {MESES[mes]} de {anoNaTela}</DropdownMenuItem>
            <DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => extrato(false)}>Todo o ano de {anoNaTela}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button data-registrar className="vivo-brilho hidden h-12 text-base sm:inline-flex" onClick={() => setPedido({ modo: 'novo' })}>{registrar}</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>

      {isError && (
        <div role="alert" className="rounded-xl border bg-card p-6 text-center">
          <p className="font-semibold">{data ? 'Sem conexão: estes são os últimos números carregados.' : 'Não foi possível carregar as DAMs.'}</p>
          <Button variant="outline" className="mt-3 h-11" onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      )}
      {!data && !isError && <div className="space-y-5" role="status" aria-label="Carregando as DAMs"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-80 rounded-xl" /></div>}
      {data && (<>
        <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')}>
          <RecebidoNoMes ano={anoNaTela} anos={[...new Set([anoAtual, ...data.anos])].sort((a, b) => b - a)} meses={data.meses} mes={mes} escolherMes={setEscolhido} mudarAno={setAno} />
        </div>
        <Button data-registrar size="lg" className="vivo-brilho h-12 w-full text-base sm:hidden" onClick={() => setPedido({ modo: 'novo' })}>{registrar}</Button>
        {/* No celular, "Fora do extrato" vem antes da lista; na tela larga, ao lado. */}
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-7 xl:grid-cols-[minmax(0,1fr)_330px]">
          <div className="xl:order-last"><ForaDoExtrato r={data} abrir={setLista} /></div>
          <QuemPagou ano={anoNaTela} mes={mes} devolucoes={data.meses[mes].devolucoes} abrir={(item) => setPedido({ modo: 'corrigir', item, forma: 'dam' })} />
        </div>
        <ListaDoExtrato lista={lista} ano={anoNaTela} resumo={data} pagar={setPedido} fechar={() => setLista(null)} />
      </>)}
      <JanelaPagamento pedido={pedido} fechar={() => setPedido(null)} aoReceber={recebeu} />
    </div>
  );
}

export default function DAMPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><DAMsAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><DAMs usarAntiga={() => trocar(true)} /></AppLayout>;
}
