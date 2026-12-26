import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, FileText, ListFilter, Loader2, MoreHorizontal, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Placa, PlacaLinha, PlacaNumero, useMoldura } from '@/components/vivo';
import { jaPagou } from '@/lib/damUtils';
import { cn } from '@/lib/utils';
import { diasDeEspera, GRUPOS, type GrupoEspera } from '@/lib/espera';
import type { ResumoAtendimentos } from '@/hooks/useAtendimentosPagina';
import { PorServico, type CartaoServico } from './PorServico';
import { FiltrosAtivos, PainelFiltros, type CampoFiltro, type DatasFiltro } from './FiltrosEspera';

export interface Etiqueta { texto: string; tom: 'alerta' | 'erro' | 'bom' | 'neutro' | 'execucao' | 'proximo' }
export interface LinhaAtendimento { servico: any; nome: string; resumo: string; operador?: string; etiquetas: Etiqueta[] }

const TOM: Record<Etiqueta['tom'], string> = {
  alerta: 'bg-amber-200/70 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200',
  erro: 'bg-destructive/10 text-red-800 dark:text-red-300',
  bom: 'bg-success/15 text-green-900 dark:text-green-300',
  neutro: 'bg-muted text-foreground/80',
  execucao: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200',
  proximo: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200',
};
const telaLarga = () => window.matchMedia('(min-width: 1280px)').matches;
const dataCurta = (d?: string | null) => (d ? d.substring(0, 10).split('-').reverse().join('/') : '');

export function AtendimentosPorEspera(p: {
  aba: string; grupo: GrupoEspera; irPara: (aba: string, grupo: GrupoEspera) => void;
  resumo?: ResumoAtendimentos; linhas: LinhaAtendimento[]; carregando: boolean; trocando: boolean; erro: boolean; tentarDeNovo: () => void;
  busca: string; mudarBusca: (v: string) => void;
  servicos: CartaoServico[];
  campos: CampoFiltro[]; datas: DatasFiltro; extras: { nome: string; tirar: () => void }[]; limparFiltros: () => void;
  pagina: number; porPagina: number; mudarPagina: (n: number) => void;
  novo: () => void; abrindoNovo: boolean; relatorio?: () => void; gerandoRelatorio: boolean;
  menu: { nome: string; acao: () => void }[]; ficha: (servico: any, fechar: () => void) => ReactNode;
}) {
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [fichaNoCelular, setFichaNoCelular] = useState(false);
  const ativa = p.aba === 'active';
  const grupos = p.resumo?.grupos;
  const espera = p.resumo?.espera;
  const semQuemAtenda = (espera?.sem_operador ?? 0) + (espera?.desativado ?? 0);
  const total = p.resumo?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / p.porPagina));
  const pagina = Math.min(p.pagina, paginas);
  // Na tela larga há sempre uma ficha aberta ao lado: a escolhida ou a primeira da lista.
  const atual = p.linhas.find((l) => l.servico.id === escolhido) ?? p.linhas[0];
  const noCelular = p.linhas.find((l) => l.servico.id === escolhido);
  useEffect(() => { if (fichaNoCelular && !noCelular) setFichaNoCelular(false); }, [fichaNoCelular, noCelular]);
  // No celular as abas rolam de lado: a escolhida fica sempre à vista.
  const { caixa: abas, moldura } = useMoldura<HTMLDivElement>('[aria-selected="true"]', `${p.aba}/${p.grupo}/${JSON.stringify(grupos)}`);
  useEffect(() => {
    const caixa = abas.current, ligada = caixa?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!caixa || !ligada) return;
    const c = caixa.getBoundingClientRect(), l = ligada.getBoundingClientRect();
    if (l.left < c.left || l.right > c.right) caixa.scrollLeft += l.left - c.left - (c.width - l.width) / 2;
  }, [abas, p.aba, p.grupo, grupos]);
  const maior = useMemo(() => Math.max(1, ...p.linhas.map((l) => diasDeEspera(l.servico))), [p.linhas]);

  const titulo = !ativa ? (p.aba === 'archived' ? 'Atendimentos finalizados' : 'Atendimentos cancelados')
    : !grupos ? 'Atendimentos'
      : grupos.pagos === 0 ? 'Ninguém que pagou está esperando'
        : <><span className="sr-only">{grupos.pagos} </span><span className="inline-block first-letter:uppercase">{grupos.pagos === 1 ? 'atendimento pago espera a máquina' : 'atendimentos pagos esperam a máquina'}</span></>;
  const outros = GRUPOS.filter((g) => g.id !== p.grupo && (grupos as any)?.[g.id] > 0);

  const aba = (id: string, nome: string, n: number | undefined, ligada: boolean, ir: () => void) => (
    <button key={id} type="button" role="tab" aria-selected={ligada} onClick={ir}
      className={cn('relative min-h-11 shrink-0 whitespace-nowrap px-3 text-[15px] transition-colors',
        ligada ? 'font-semibold text-primary' : 'text-foreground/75 hover:text-foreground')}>
      {nome}{n !== undefined && <span className="ml-1.5 font-semibold tabular-nums">{n}</span>}
    </button>
  );

  const novo = (
    <Button size="lg" className={cn('hidden h-12 shrink-0 sm:inline-flex', ativa && 'bg-white text-[#74401f] hover:bg-white/90')} onClick={p.novo}>
      {p.abrindoNovo ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Plus className="mr-2 h-5 w-5" />}Novo atendimento
    </Button>
  );

  return (
    <div className="space-y-4 pb-20 sm:pb-0">
      {/* Só a fila ganha a placa: em Finalizados, as abas e os cartões por serviço já dizem tudo. */}
      {ativa ? (
        <Placa cor="terra" seta>
          <div className="flex items-center gap-x-6 gap-y-3">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-4 sm:justify-start sm:gap-5">
              <h1 className="text-[25px] font-bold leading-[1.1] tracking-tight sm:text-[32px]">{titulo}</h1>
              {!!grupos?.pagos && <PlacaNumero oculto texto={String(grupos.pagos)} className="text-[34px] sm:text-[40px]" />}
            </div>
            {novo}
          </div>
          {!!grupos?.pagos && (
            <dl className="mt-3 sm:max-w-md">
              <PlacaLinha nome="Espera mais longa">{espera?.maior ?? 0} {espera?.maior === 1 ? 'dia' : 'dias'}</PlacaLinha>
              {semQuemAtenda > 0 && <PlacaLinha nome="Sem operador para atender">{semQuemAtenda}</PlacaLinha>}
            </dl>
          )}
        </Placa>
      ) : <header className="flex min-h-12 items-center gap-4"><h1 className="flex-1 text-2xl font-bold leading-tight tracking-tight sm:text-[28px]">{titulo}</h1>{novo}</header>}

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1 basis-full sm:basis-0">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input type="search" aria-label="Buscar atendimento" className="h-12 bg-card pl-11 text-base" value={p.busca}
            onChange={(e) => p.mudarBusca(e.target.value)} placeholder="Nome, CPF ou telefone do produtor" />
        </div>
        <Button variant="outline" className="h-12 flex-1 bg-card sm:flex-none" aria-expanded={filtrosAbertos} aria-controls="painel-filtros" onClick={() => setFiltrosAbertos((v) => !v)}>
          <ListFilter className="mr-2 h-5 w-5" />Filtrar
        </Button>
        {p.relatorio && (
          <Button variant="outline" className="h-12 flex-1 bg-card sm:flex-none" disabled={p.gerandoRelatorio} onClick={p.relatorio}>
            {p.gerandoRelatorio ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <FileText className="mr-2 h-5 w-5" />}Relatório
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">{p.menu.map((m) => <DropdownMenuItem key={m.nome} className="min-h-11 text-[15px]" onSelect={m.acao}>{m.nome}</DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
      </div>
      {filtrosAbertos && <PainelFiltros campos={p.campos} datas={p.datas} />}
      <FiltrosAtivos campos={p.campos} datas={p.datas} extras={p.extras} limpar={p.limparFiltros} />

      <PorServico titulo={ativa ? 'Abertos por serviço' : p.aba === 'archived' ? 'Finalizados por serviço' : 'Cancelados por serviço'} cartoes={p.servicos} />

      <div ref={abas} role="tablist" aria-label="Situação dos atendimentos" className="relative flex overflow-x-auto border-b [scrollbar-width:none]">
        <span ref={moldura} aria-hidden className="vivo-moldura absolute bottom-0 left-0 h-[3px] rounded-full bg-amber-500" />
        {GRUPOS.map((g) => aba(g.id, g.nome, ativa ? (grupos as any)?.[g.id] : undefined, ativa && p.grupo === g.id, () => p.irPara('active', g.id)))}
        {aba('todos', 'Todos os abertos', ativa && grupos ? grupos.pagos + grupos.fila + grupos.falta_pagar + grupos.sem_dam : undefined, ativa && p.grupo === '', () => p.irPara('active', ''))}
        <span className="flex-1" />
        {aba('archived', 'Finalizados', undefined, p.aba === 'archived', () => p.irPara('archived', ''))}
        {aba('cancelled', 'Cancelados', undefined, p.aba === 'cancelled', () => p.irPara('cancelled', ''))}
      </div>

      {p.erro ? (
        <div role="alert" className="rounded-xl border bg-card p-8 text-center">
          <p className="font-semibold">Não foi possível carregar os atendimentos.</p>
          <p className="mt-1 text-muted-foreground">Confira a internet e tente de novo.</p>
          <Button variant="outline" className="mt-4" onClick={p.tentarDeNovo}>Tentar de novo</Button>
        </div>
      ) : p.carregando ? (
        <div className="overflow-hidden rounded-xl border bg-card" aria-label="Carregando atendimentos">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="flex gap-5 border-b p-4"><Skeleton className="h-10 w-16" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-1/2" /></div></div>)}
        </div>
      ) : !p.linhas.length ? (
        <div className="rounded-xl border bg-card p-8 text-center">
          <p className="font-semibold">{p.busca ? `Nada encontrado para "${p.busca}" aqui.` : 'Nenhum atendimento aqui.'}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {ativa && outros.map((g) => <Button key={g.id} variant="outline" onClick={() => p.irPara('active', g.id)}>Ver {(grupos as any)[g.id]} em {g.nome}</Button>)}
            {ativa && !!p.busca && !outros.length && <Button variant="outline" onClick={() => p.irPara('archived', '')}>Procurar nos finalizados</Button>}
          </div>
        </div>
      ) : (
        <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-5 transition-opacity duration-200 xl:grid-cols-[minmax(0,1fr)_380px]', p.trocando && 'opacity-60')} aria-busy={p.trocando}>
          <div>
            <ul key={`${p.aba}/${p.grupo}/${pagina}`} className="overflow-hidden rounded-xl border bg-card">
              {p.linhas.map((l, i) => {
                const dias = diasDeEspera(l.servico);
                return (
                  <li key={l.servico.id} className="vivo-linha vivo-entra border-b last:border-b-0" data-marcada={atual?.servico.id === l.servico.id} style={{ '--i': i } as React.CSSProperties}>
                    <button type="button" aria-current={atual?.servico.id === l.servico.id ? 'true' : undefined}
                      onClick={() => { setEscolhido(l.servico.id); if (!telaLarga()) setFichaNoCelular(true); }}
                      className={cn('flex w-full items-start gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/60 active:bg-muted sm:items-center sm:gap-5', atual?.servico.id === l.servico.id && 'xl:bg-primary/[0.07]')}>
                      <span className="w-[72px] shrink-0">
                        {ativa ? (<>
                          <span className="text-2xl font-bold leading-none tracking-tight tabular-nums">{dias}</span>
                          <span className="ml-1 text-sm text-muted-foreground">{dias === 1 ? 'dia' : 'dias'}</span>
                          <span className="mt-1.5 block h-1 rounded-full bg-muted"><span className={cn('block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none', jaPagou(l.servico) ? 'bg-amber-500' : 'bg-foreground/25')} style={{ width: `${Math.max(4, (dias / maior) * 100)}%` }} /></span>
                        </>) : <span className="text-sm tabular-nums text-muted-foreground">{dataCurta(l.servico.completed_at || l.servico.cancelled_at || l.servico.scheduled_date)}</span>}
                      </span>
                      <span className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                        <span className="block min-w-0 flex-1">
                          <span className="block truncate text-base font-semibold">{l.nome}</span>
                          <span className="block text-sm text-muted-foreground">{l.resumo}</span>
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 sm:mt-0 sm:max-w-[45%] sm:justify-end">
                          {l.etiquetas.map((e) => <span key={e.texto} className={cn('whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-semibold', TOM[e.tom])}>{e.texto}</span>)}
                          {l.operador && <span className="text-sm">{l.operador}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {paginas > 1 && (
              <nav className="mt-3 flex items-center justify-between gap-3" aria-label="Páginas">
                <Button variant="outline" className="h-11" disabled={pagina === 1} onClick={() => p.mudarPagina(pagina - 1)}><ChevronLeft className="mr-1 h-5 w-5" />Anterior</Button>
                <span className="text-sm text-muted-foreground tabular-nums">Página {pagina} de {paginas} · {total} no total</span>
                <Button variant="outline" className="h-11" disabled={pagina === paginas} onClick={() => p.mudarPagina(pagina + 1)}>Próxima<ChevronRight className="ml-1 h-5 w-5" /></Button>
              </nav>
            )}
          </div>
          <aside aria-label="Atendimento escolhido" className="hidden self-start overflow-y-auto rounded-xl border bg-card px-5 pt-5 pb-3 xl:sticky xl:top-20 xl:flex xl:max-h-[calc(100dvh-6.5rem)] xl:min-h-[480px] xl:flex-col [&>div]:flex-1">
            {atual && p.ficha(atual.servico, () => {})}
          </aside>
        </div>
      )}

      <Sheet open={fichaNoCelular && !!noCelular} onOpenChange={setFichaNoCelular}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl bg-card pb-3 xl:hidden">
          <SheetHeader><SheetTitle className="sr-only">Atendimento de {noCelular?.nome}</SheetTitle></SheetHeader>
          {noCelular && p.ficha(noCelular.servico, () => setFichaNoCelular(false))}
        </SheetContent>
      </Sheet>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
        <Button size="lg" className="h-12 w-full text-base" onClick={p.novo}>
          {p.abrindoNovo ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Plus className="mr-2 h-5 w-5" />}Novo atendimento
        </Button>
      </div>
    </div>
  );
}
