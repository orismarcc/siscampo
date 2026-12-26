import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { FileDown, MoreHorizontal, Search, X } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/auditoria/auditoria.css';
import { Colunas, Diario } from '@/components/auditoria/Diario';
import { Detalhe } from '@/components/auditoria/Detalhe';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, NumeroVivo } from '@/components/vivo';
import { buscarTudo, useDiario, type Filtro } from '@/hooks/useAuditoria';
import { useToast } from '@/hooks/use-toast';
import { inteiro } from '@/lib/analises';
import { FILTRO_ACOES, FILTRO_MODULOS, colunaPorExtenso, diaPorExtenso, outroPeriodo, periodo, type Assunto, type Mudanca, type Passo } from '@/lib/auditoria';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const AuditoriaAntiga = telaSobDemanda(() => import('@/pages/AuditoriaAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:auditoria', ESPERA = 350;
const QUADROS: { id: Assunto | null; nome: string; tom: string }[] = [
  { id: null, nome: 'Todas as mudanças', tom: 'verde' }, { id: 'valores', nome: 'Valores e DAMs', tom: 'mudou' }, { id: 'exclusoes', nome: 'Exclusões', tom: 'excluiu' }, { id: 'acessos', nome: 'Acessos e senhas', tom: 'acesso' },
];
const diaValido = (v: string | null) => (v && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v) ? v : null);

function Escolha({ nome, todos, opcoes, valor, mudar }: { nome: string; todos: string; opcoes: { id: string; nome: string }[]; valor: string | null; mudar: (v: string | null) => void }) {
  return (
    <Select value={valor ?? 'todos'} onValueChange={(v) => mudar(v === 'todos' ? null : v)}>
      <SelectTrigger aria-label={nome} className="h-[52px] min-w-0 flex-[1_1_150px] rounded-2xl border-[1.5px] bg-card text-base sm:max-w-[230px]"><SelectValue /></SelectTrigger>
      <SelectContent>{[{ id: 'todos', nome: todos }, ...opcoes].map((o) => <SelectItem key={o.id} value={o.id} className="min-h-11 text-[15px]">{o.nome}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function Auditoria({ usarAntiga }: { usarAntiga: () => void }) {
  const { toast } = useToast(), [url, setUrl] = useSearchParams(), { state } = useLocation();
  // O nome procurado não vai para o endereço, que fica no histórico do navegador; vai junto com a página, e volta com ela.
  const busca: string = state?.busca ?? '', [texto, setTexto] = useState(busca);
  const mudar = (novo: Record<string, string | null>, procura = busca) => setUrl((u) => { const q = new URLSearchParams(u); Object.entries(novo).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v))); return q; }, { replace: true, state: procura ? { busca: procura } : null });
  const aplicar = useRef(mudar), aplicada = useRef(busca); aplicar.current = mudar;
  // Mudou por fora do campo (voltar no navegador, tocar no menu): o campo acompanha.
  useEffect(() => { if (busca !== aplicada.current) { aplicada.current = busca; setTexto(busca); } }, [busca]);
  useEffect(() => {
    if (texto.trim() === busca) return;
    const t = setTimeout(() => { aplicada.current = texto.trim(); aplicar.current({ dia: null }, texto.trim()); }, ESPERA);
    return () => clearTimeout(t);
  }, [texto, busca]);

  const f: Filtro = {
    busca, passo: (['semana', 'mes'] as Passo[]).find((p) => p === url.get('passo')) ?? 'dia', ate: diaValido(url.get('ate')), coluna: diaValido(url.get('dia')),
    assunto: QUADROS.find((q) => q.id && q.id === url.get('so'))?.id ?? null, modulo: FILTRO_MODULOS.find((m) => m.id === url.get('modulo'))?.id ?? null, acao: FILTRO_ACOES.find((a) => a.id === url.get('acao'))?.id ?? null,
  };
  const { data, isLoading, isError, isPlaceholderData, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useDiario(f);
  const d = data?.pages[0], linhas = data?.pages.flatMap((p) => p.linhas) ?? [], nomes = Object.assign({}, ...(data?.pages.map((p) => p.nomes) ?? [])) as Record<string, string>;
  // Enquanto a resposta nova não chega, a tela antiga continua, mais clara. As colunas seguem o que foi pedido.
  const procurando = !!busca, colunas = !procurando && d?.colunas.length ? d : null;

  const de = useRef<HTMLElement | null>(null), [aberta, setAberta] = useState<Mudanca | null>(null), [gerando, setGerando] = useState(false);
  const relatorio = async () => {
    if (!d) return;
    setGerando(true);
    try {
      const { baixarPdfDaAuditoria, LIMITE_DO_RELATORIO } = await import('@/lib/auditoriaPdf'), tudo = await buscarTudo(f, LIMITE_DO_RELATORIO);
      const quando = procurando ? `Nome procurado: ${busca} (todo o histórico)` : f.coluna ? colunaPorExtenso(f.coluna, f.passo) : periodo(tudo.colunas[0].ini, tudo.colunas[6].ini, f.passo);
      await baixarPdfDaAuditoria(tudo, [quando[0].toUpperCase() + quando.slice(1), [f.assunto && QUADROS.find((q) => q.id === f.assunto)!.nome, f.modulo && FILTRO_MODULOS.find((m) => m.id === f.modulo)!.nome, f.acao && FILTRO_ACOES.find((a) => a.id === f.acao)!.nome].filter(Boolean).join(', ')].filter(Boolean));
    } catch { toast({ title: 'Não foi possível gerar o relatório', description: 'Confira a internet e tente de novo.', variant: 'destructive' }); } finally { setGerando(false); }
  };
  const filtrado = f.assunto || f.modulo || f.acao;

  return (
    <div className="aud space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Auditoria</h1>
        <Button variant="outline" className="vivo-tecla h-12 bg-card px-4 text-base" disabled={!d?.total || gerando || isPlaceholderData} onClick={relatorio}><FileDown aria-hidden className="gesto-desce mr-1.5 h-5 w-5" />{gerando ? 'Gerando' : 'Relatório'}</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Auditoria antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>

      <Casas>{QUADROS.map((q) => (
        <button key={q.nome} type="button" data-tom={q.tom} aria-pressed={f.assunto === q.id} onClick={() => mudar({ so: f.assunto === q.id ? null : q.id, dia: null })} className="vivo-casa an-aperta flex min-h-[72px] flex-col justify-start px-4 py-2.5 text-left transition-colors">
          <b className="block text-[24px] leading-tight tracking-tight">{d ? <NumeroVivo texto={inteiro(d.quadros[q.id ?? 'tudo'])} /> : '–'}</b><span className="flex items-center gap-2 text-[15px] leading-tight"><span className="aud-ponto" aria-hidden />{q.nome}</span>
        </button>))}</Casas>

      <div className="flex flex-wrap gap-2.5">
        <div className="relative min-w-0 flex-[1_1_260px] sm:max-w-[420px]">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" />
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Procurar pessoa ou produtor" placeholder="Pessoa ou produtor" autoComplete="off" className="h-[52px] rounded-2xl border-[1.5px] bg-card pl-11 pr-12 text-base" />
          {texto && <button type="button" aria-label="Limpar a busca" onClick={() => { setTexto(''); aplicada.current = ''; mudar({}, ''); }} className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-xl"><X aria-hidden className="h-5 w-5" /></button>}
        </div>
        <Escolha nome="Módulo" todos="Todos os módulos" opcoes={FILTRO_MODULOS} valor={f.modulo} mudar={(v) => mudar({ modulo: v, dia: null })} />
        <Escolha nome="Ação" todos="Todas as ações" opcoes={FILTRO_ACOES} valor={f.acao} mudar={(v) => mudar({ acao: v, dia: null })} />
      </div>

      {isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4">
          <p className="flex-[1_1_240px] font-semibold">{d ? 'Não foi possível atualizar. Estas são as últimas mudanças carregadas.' : 'Não foi possível carregar a auditoria. Nada foi apagado.'}</p>
          <Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => (isFetchNextPageError ? fetchNextPage() : refetch())}>Tentar de novo</Button>
        </div>
      )}
      {isLoading && <div role="status" aria-label="Carregando a auditoria" className="space-y-3"><Skeleton className="h-[190px] rounded-2xl" />{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[66px] rounded-xl" />)}</div>}
      {d && <>
        {colunas && <Colunas d={colunas} passo={f.passo} coluna={f.coluna} noPresente={!f.ate} mudarPasso={(p) => mudar({ passo: p === 'dia' ? null : p, dia: null })} escolher={(c) => mudar({ dia: c })} andar={(s) => mudar({ ate: outroPeriodo(f.ate, f.passo, s), dia: null })} />}
        <p aria-live="polite" className="text-[16px]">
          <b className="tabular-nums">{inteiro(d.total)}</b> {d.total === 1 ? 'mudança' : 'mudanças'}{procurando ? <> com "{busca}", em todo o histórico</> : f.coluna ? `, ${colunaPorExtenso(f.coluna, f.passo).toLowerCase()}` : ''}
        </p>
        <div className={cn('transition-opacity', isPlaceholderData && 'opacity-50')} aria-busy={isPlaceholderData}>
          {linhas.length ? <Diario key={JSON.stringify(f)} linhas={linhas} nomes={nomes} abrir={(m, origem) => { de.current = origem; setAberta(m); }} />
            : <div className="space-y-4 rounded-2xl border-[1.5px] border-dashed p-7 text-center">
              <p className="text-foreground/75">{procurando ? `Nada encontrado com "${busca}"${filtrado ? ' e esses filtros' : ''}. Tente só o primeiro nome.` : f.coluna ? 'Nenhuma mudança aqui. Escolha outra coluna.' : filtrado ? 'Nenhuma mudança com esses filtros neste período.' : 'Nenhuma mudança neste período.'}</p>
              {d.anterior && <Button variant="outline" className="vivo-tecla h-auto min-h-12 whitespace-normal bg-card text-base" onClick={() => mudar({ ate: d.anterior, dia: null })}>Ver a anterior, de {diaPorExtenso(d.anterior).split(', ')[1]}</Button>}
              {!!filtrado && !d.anterior && <Button variant="outline" className="vivo-tecla h-12 bg-card text-base" onClick={() => mudar({ so: null, modulo: null, acao: null })}>Tirar os filtros</Button>}
            </div>}
        </div>
        {hasNextPage && !isPlaceholderData && <Button variant="outline" className="vivo-tecla h-12 w-full bg-card text-base" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>{isFetchingNextPage ? 'Buscando' : `Mostrar mais (faltam ${inteiro(d.total - linhas.length)})`}</Button>}
      </>}
      <Detalhe m={aberta} nomes={nomes} de={de.current} fechar={() => setAberta(null)} />
    </div>
  );
}

export default function AuditPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><AuditoriaAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Auditoria usarAntiga={() => trocar(true)} /></AppLayout>;
}
