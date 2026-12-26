import { Suspense, lazy, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Plus, Search } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/assentamentos/assentamentos.css';
import { Janela } from '@/components/analises/Janela';
import { Cadastro } from '@/components/assentamentos/Cadastro';
import { Estrada } from '@/components/assentamentos/Estrada';
import { Ficha, QuemFalta, type Acao } from '@/components/assentamentos/Ficha';
import { GlebasManagerDialog } from '@/components/GlebasManagerDialog';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, Contorno, NumeroVivo, semMovimento, useMoldura } from '@/components/vivo';
import { buscarFaltam, esperandoNoLugar, useLugares } from '@/hooks/useAssentamentos';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { useToast } from '@/hooks/use-toast';
import { inteiro } from '@/lib/analises';
import { ORDENS, caminho, contar, haQuanto, mostrar, type Lugar, type Ordem, type Quadro } from '@/lib/assentamentos';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const AssentamentosAntigo = telaSobDemanda(() => import('@/pages/AssentamentosAntigo') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const OperadorDoLugar = lazy(() => import('@/components/assentamentos/OperadorDoLugar'));
const VISUAL = 'siscampo:assentamentos';
const QUADROS: { id: Quadro | null; nome: string; tom: string }[] = [
  { id: null, nome: 'Lugares', tom: 'verde' }, { id: 'esperando', nome: 'Pedidos esperando', tom: 'ambar' }, { id: 'sem_operador', nome: 'Sem operador', tom: 'vermelho' }, { id: 'metade', nome: 'Menos da metade atendida', tom: 'cinza' },
];

function Linha({ l, i, abrir }: { l: Lugar; i: number; abrir: (l: Lugar, de: HTMLElement) => void }) {
  return (
    <li data-lugar={l.id} className="bg-card [&+li]:border-t-[1.5px]">
      <button type="button" className="ass-linha" onClick={(e) => abrir(l, e.currentTarget)}>
        <strong className="break-words text-[17px] leading-tight">{l.nome}</strong>
        <Estrada ate={caminho(l)} i={i} />
        <span className="text-[15px] text-foreground/75">{l.produtores ? <><b className="tabular-nums text-foreground">{inteiro(l.atendidos)}</b> de <b className="tabular-nums text-foreground">{inteiro(l.produtores)}</b> {l.produtores === 1 ? 'atendido' : 'atendidos'}</> : 'Nenhum produtor'}</span>
        <span className="text-right text-[15px]">{l.esperando
          ? <><span className="ass-selo">{inteiro(l.esperando)} esperando</span><span className="mt-0.5 block text-foreground/75">{haQuanto(l.desde)}</span></>
          : <span className="ass-selo" data-calmo>Ninguém esperando</span>}</span>
      </button>
    </li>
  );
}

/** Quando a ordem muda, cada estrada desliza do lugar antigo para o novo. */
function useDeslizar(chave: string) {
  const lista = useRef<HTMLUListElement>(null), antes = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const agora = new Map<string, number>();
    lista.current?.querySelectorAll<HTMLElement>('[data-lugar]').forEach((li) => {
      const y = li.offsetTop, de = antes.current.get(li.dataset.lugar!);
      agora.set(li.dataset.lugar!, y);
      if (de !== undefined && de !== y && li.animate && !semMovimento()) li.animate([{ transform: `translateY(${de - y}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    antes.current = agora;
  }, [chave]);
  return lista;
}

function Assentamentos({ usarAntiga }: { usarAntiga: () => void }) {
  const { toast } = useToast(), [url, setUrl] = useSearchParams(), [busca, setBusca] = useState('');
  const { data, isLoading, isError, refetch } = useLugares();
  usePainelAoVivo();
  const lugares = data ?? [], quadro = QUADROS.find((q) => q.id && q.id === url.get('so'))?.id ?? null, ordem: Ordem = ORDENS.find((o) => o.id === url.get('ordem'))?.id ?? 'nome';
  // Filtro, ordem e lugar aberto ficam no endereço: voltar dos produtores traz a ficha como estava.
  const mudar = (novo: Record<string, string | null>) => setUrl((u) => { const q = new URLSearchParams(u); Object.entries(novo).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v))); return q; }, { replace: true });
  const vistos = mostrar(lugares, quadro, ordem, busca), aberto = lugares.find((l) => l.id === url.get('lugar')) ?? null, faltam = url.get('ver') === 'falta';

  const de = useRef<HTMLElement | null>(null), [janela, setJanela] = useState<{ acao: 'novo' | 'editar' | 'glebas' | 'operador'; lugar: Lugar | null } | null>(null), [gerando, setGerando] = useState(false);
  const fecharLugar = () => mudar({ lugar: null, ver: null });
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', ordem);
  const lista = useDeslizar(vistos.map((l) => l.id).join());

  const agir = async (acao: Acao) => {
    if (!aberto) return;
    if (acao !== 'relatorio') return setJanela({ acao, lugar: aberto });
    setGerando(true);
    try {
      const [{ baixarPdfDoLugar }, resto, pedidos] = await Promise.all([import('@/lib/lugarPdf'), buscarFaltam(aberto.id, null), esperandoNoLugar(aberto.id)]);
      await baixarPdfDoLugar(aberto, resto.lista, pedidos);
    } catch { toast({ title: 'Não foi possível gerar o relatório', description: 'Confira a internet e tente de novo.', variant: 'destructive' }); } finally { setGerando(false); }
  };

  return (
    <div className="ass space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Assentamentos</h1>
        <Button className="vivo-tecla h-12 px-4 text-base" disabled={!data} onClick={() => setJanela({ acao: 'novo', lugar: null })}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Cadastrar</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Assentamentos antigo</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>

      <Casas>{QUADROS.map((q) => (
        <button key={q.nome} type="button" data-tom={q.tom} aria-pressed={quadro === q.id} onClick={() => mudar({ so: quadro === q.id ? null : q.id })} className="vivo-casa an-aperta flex min-h-[72px] flex-col justify-start px-4 py-2.5 text-left transition-colors">
          <b className="block text-[24px] leading-tight tracking-tight">{data ? <NumeroVivo texto={inteiro(q.id ? contar(lugares, q.id) : lugares.length)} /> : '–'}</b><span className="flex items-center gap-2 text-[15px] leading-tight"><span className="ass-ponto" aria-hidden />{q.nome}</span>
        </button>))}</Casas>

      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-0 flex-[1_1_240px] sm:max-w-[420px]"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar o lugar" placeholder="Procurar o lugar" className="h-[52px] rounded-2xl border-[1.5px] bg-card pl-11 text-base" /></div>
        <div ref={caixa} role="group" aria-label="Ordem" className="relative flex w-full gap-1 rounded-2xl border-[1.5px] bg-card p-1 min-[420px]:w-max">
          <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-1 left-0 rounded-xl bg-primary" />
          {ORDENS.map((o) => <button key={o.id} type="button" aria-pressed={ordem === o.id} onClick={() => mudar({ ordem: o.id === 'nome' ? null : o.id })} className={cn('relative min-h-[44px] flex-auto whitespace-nowrap rounded-xl px-3 text-[15px] font-semibold transition-colors', ordem === o.id ? 'text-primary-foreground' : 'text-foreground')}>{o.nome}</button>)}
        </div>
      </div>

      {isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4">
          <p className="flex-[1_1_240px] font-semibold">{data ? 'Não foi possível atualizar. Estes são os últimos números carregados.' : 'Não foi possível carregar os assentamentos. Nada foi apagado.'}</p>
          <Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      )}
      {isLoading ? <div role="status" aria-label="Carregando os assentamentos" className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[92px] rounded-xl" />)}</div>
        : data && (!vistos.length
          ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center text-foreground/75">{busca.trim() ? `Nada encontrado com "${busca.trim()}".` : !lugares.length ? 'Nenhum assentamento cadastrado ainda.' : quadro === 'sem_operador' ? 'Todos os lugares têm operador.' : quadro === 'esperando' ? 'Ninguém esperando.' : 'Todos já passaram da metade.'}</p>
          : <div className="relative rounded-2xl border-[1.5px] bg-card"><Contorno /><ul ref={lista} aria-label="Assentamentos" className="relative overflow-hidden rounded-[14px]">{vistos.map((l, i) => <Linha key={l.id} l={l} i={i} abrir={(x, origem) => { de.current = origem; mudar({ lugar: x.id, ver: null }); }} />)}</ul></div>)}

      <Janela aberta={!!aberto} fechar={fecharLugar} de={de.current} titulo={aberto?.nome ?? ''}>
        {aberto && <div className="ass">{faltam ? <QuemFalta l={aberto} voltar={() => mudar({ ver: null })} /> : <Ficha key={aberto.id} l={aberto} agir={agir} gerando={gerando} verFaltam={() => mudar({ ver: 'falta' })} />}</div>}
      </Janela>
      {(janela?.acao === 'novo' || janela?.acao === 'editar') && <Cadastro lugar={janela.lugar} lugares={lugares} fechar={() => setJanela(null)} excluido={() => { setJanela(null); fecharLugar(); }} />}
      <GlebasManagerDialog open={janela?.acao === 'glebas'} onOpenChange={(o) => !o && setJanela(null)} settlement={janela?.acao === 'glebas' && janela.lugar ? { id: janela.lugar.id, name: janela.lugar.nome } : null} />
      {janela?.acao === 'operador' && janela.lugar && <Suspense fallback={null}><OperadorDoLugar lugar={janela.lugar.id} fechar={() => setJanela(null)} /></Suspense>}
    </div>
  );
}

export default function SettlementsPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><AssentamentosAntigo usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Assentamentos usarAntiga={() => trocar(true)} /></AppLayout>;
}
