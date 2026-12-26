import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { List, Map as Mapa, MoreHorizontal, Plus, Search, X } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/produtores/produtores.css';
import { Janela } from '@/components/analises/Janela';
import { ProducerForm, type ProducerFormData } from '@/components/forms/ProducerForm';
import { AppLayout } from '@/components/layout/AppLayout';
import { Cartao } from '@/components/produtores/Cartao';
import { ExcluirVarios } from '@/components/produtores/ExcluirVarios';
import { Ficha, type Foco } from '@/components/produtores/Ficha';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { PRODUTORES, useFichaDoProdutor, useProdutores } from '@/hooks/useProdutores';
import { useCreateProducer, useGlebas, useLocations, useProducers, useSettlements, useUpdateProducer } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { DESTINOS, guardarAberto, lerAbertos, paraBanco, paraFormulario, type Filtros, type Produtor } from '@/lib/produtores';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const ProdutoresAntigo = telaSobDemanda(() => import('@/pages/ProdutoresAntigo') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const ProducersMap = lazy(() => import('@/components/ProducersMap'));
const VISUAL = 'siscampo:produtores', LOTE = 24;
const QUADROS = [{ id: 'todos', nome: 'Todos', tom: 'verde' }, { id: 'esperando', nome: 'Esperando atendimento', tom: 'ambar' }, { id: 'no_ano', nome: 'Atendidos no ano', tom: 'verde' }, { id: 'nunca', nome: 'Nunca atendidos', tom: 'cinza' }] as const;
const SELETOR = 'h-12 min-w-0 flex-[1_1_150px] cursor-pointer text-ellipsis rounded-xl border-[1.5px] bg-card px-3 text-base sm:max-w-[290px]';
type Editando = { p: ReturnType<typeof paraFormulario> | null; foco?: Foco; nome?: string };

function NoMapa({ filtros, abrir }: { filtros: Filtros; abrir: (id: string) => void }) {
  const lista = useProdutores(filtros, null), { data: todos, isError, refetch } = useProducers(), { data: lugares = [] } = useSettlements();
  const visiveis = useMemo(() => { const ids = new Set(lista.data?.itens.map((p) => p.id)); return ((todos ?? []) as any[]).filter((p) => ids.has(p.id)); }, [lista.data, todos]);
  if ((isError && !todos) || (lista.isError && !lista.data)) return <Falhou tentar={() => { void refetch(); void lista.refetch(); }} texto="Não foi possível carregar o mapa." />;
  if (!todos || !lista.data) return <Skeleton className="h-[520px] rounded-2xl" />;
  return <Suspense fallback={<Skeleton className="h-[520px] rounded-2xl" />}><ProducersMap producers={visiveis} settlements={lugares as { id: string; name: string }[]} onOpenProducer={abrir} /></Suspense>;
}
const Falhou = ({ texto, tentar }: { texto: string; tentar: () => void }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4">
    <p className="flex-[1_1_240px] font-semibold">{texto}</p><Button variant="outline" className="vivo-tecla h-12 text-base" onClick={tentar}>Tentar de novo</Button>
  </div>
);

function Balcao({ usarAntiga }: { usarAntiga: () => void }) {
  const [url, setUrl] = useSearchParams(), lugar = useLocation(), ir = useNavigate(), qc = useQueryClient(), { canDelete } = useAuth();
  // A busca fica na memória da página, nunca no endereço: pode ser um CPF.
  const [texto, setTexto] = useState<string>(() => (lugar.state as any)?.busca ?? ''), [busca, setBusca] = useState(texto.trim());
  const [limite, setLimite] = useState(LOTE), [abertos, setAbertos] = useState(lerAbertos), [editando, setEditando] = useState<Editando | null>(null), [varios, setVarios] = useState(false);
  const de = useRef<HTMLElement | null>(null), campo = useRef<HTMLInputElement>(null);
  const { data: lugares = [] } = useSettlements(), { data: glebas = [] } = useGlebas(), { data: localidades = [] } = useLocations(), criar = useCreateProducer(), mudarCadastro = useUpdateProducer();
  usePainelAoVivo();

  const assentamento = url.get('assentamento') ?? '', gleba = url.get('gleba') ?? '', distribui = url.get('distribui') ?? '', so = QUADROS.find((q) => q.id === url.get('so'))?.id ?? null, mapa = url.get('ver') === 'mapa', id = url.get('produtor');
  const mudar = (x: Record<string, string | null>) => { setLimite(LOTE); setUrl((u) => { const q = new URLSearchParams(u); Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); return q; }, { replace: true, state: { busca: texto } }); };
  // O endereço de agora, não o de quando começou a digitar: a ficha pode ter sido aberta nesse meio-tempo.
  const agora = useRef(url); agora.current = url;
  useEffect(() => {
    if (texto.trim() === busca) return;
    const t = setTimeout(() => { setBusca(texto.trim()); setLimite(LOTE); setUrl(agora.current, { replace: true, state: { busca: texto } }); }, texto.trim() ? 250 : 0);
    return () => clearTimeout(t);
  }, [texto]); // eslint-disable-line react-hooks/exhaustive-deps

  const parado = !busca && !assentamento && !distribui && !so && !mapa;
  const filtros: Filtros = { busca, assentamento, gleba, distribui, ...(so && so !== 'todos' ? { quadro: so } : {}) };
  // Parada, a tela mostra quem chegou por último ao cadastro; com filtro, a lista.
  const lista = useProdutores(parado ? { ordem: 'novos' } : filtros, parado ? 3 : limite), ultimos = useProdutores({ ids: abertos.slice(0, 3) }, 3, parado && abertos.length > 0);
  const dados = lista.data, itens = dados?.itens ?? [], quadros = dados?.quadros, glebasDaqui = (glebas as any[]).filter((g) => g.settlement_id === assentamento);

  const ficha = useFichaDoProdutor(id), nome = ficha.data?.name ?? [...itens, ...(ultimos.data?.itens ?? [])].find((p) => p.id === id)?.nome ?? 'Produtor';
  useEffect(() => { if (id && ficha.data) setAbertos(guardarAberto(id)); }, [id, ficha.data]);
  const abrir = (x: string, origem?: HTMLElement) => { de.current = origem ?? null; mudar({ produtor: x }); }, fechar = () => mudar({ produtor: null });
  const pedir = (x: string) => { setAbertos(guardarAberto(x)); ir(`/services?novo&produtor=${x}`); };

  const opcoes = useMemo(() => ({
    settlements: (lugares as any[]).map((s) => ({ ...s, createdAt: new Date(s.created_at || Date.now()) })), locations: (localidades as any[]).map((l) => ({ id: l.id, name: l.name, settlementId: l.settlement_id, createdAt: new Date(l.created_at || Date.now()) })),
    glebas: (glebas as any[]).map((g) => ({ id: g.id, name: g.name, settlementId: g.settlement_id })),
  }), [lugares, localidades, glebas]);
  // Só fecha depois que o banco confirma. Se recusar, o que foi digitado continua na tela.
  const salvar = async (d: ProducerFormData): Promise<boolean> => {
    const antes = editando?.p ?? null, vai = paraBanco(d, antes);
    try {
      if (!antes) { const novo = await criar.mutateAsync(vai as any); void qc.invalidateQueries({ queryKey: PRODUTORES }); de.current = null; setTexto(''); mudar({ produtor: novo.id }); return true; }
      if (Object.keys(vai).length) { await mudarCadastro.mutateAsync({ id: antes.id, ...vai }); void qc.invalidateQueries({ queryKey: PRODUTORES }); }
      return true;
    } catch { return false; }
  };
  const cartoes = (l: Produtor[]) => <ul className="pro-lista">{l.map((p, i) => <Cartao key={p.id} p={p} i={i % LOTE} busca={busca} abrir={abrir} pedir={pedir} />)}</ul>;
  const nomeNovo = busca && !/\d/.test(busca) ? busca : '';

  return (
    <div className="pro space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Produtores</h1>
        <Button className="vivo-tecla h-12 px-4 text-base" onClick={() => setEditando({ p: null, nome: nomeNovo })}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Novo produtor</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canDelete && <DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => setVarios(true)}>Excluir vários</DropdownMenuItem>}
            <DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Produtores antigo</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="pro-balcao">
        <label htmlFor="pro-busca" className="mb-2.5 block text-[19px] font-bold tracking-tight">Quem você procura?</label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-foreground/60" />
          <Input ref={campo} id="pro-busca" type="search" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Nome, CPF ou telefone" />
          {texto && <button type="button" aria-label="Limpar a busca" className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl" onClick={() => { setTexto(''); campo.current?.focus(); }}><X className="h-5 w-5" /></button>}
        </div>
      </div>

      <Casas>{QUADROS.map((q) => (
        <button key={q.id} type="button" aria-pressed={so === q.id} onClick={() => mudar({ so: so === q.id ? null : q.id })} className="vivo-casa an-aperta flex min-h-[72px] flex-col justify-start px-4 py-2.5 text-left transition-colors">
          <b className="block text-[24px] leading-tight tracking-tight">{quadros ? <NumeroVivo texto={inteiro(quadros[q.id])} /> : '–'}</b><span className="flex items-center gap-2 text-[15px] leading-tight"><span className="pro-ponto" style={{ '--tom': `var(--tom-${q.tom})` } as React.CSSProperties} aria-hidden />{q.nome}</span>
        </button>))}</Casas>

      <div className="flex flex-wrap gap-2.5">
        <select aria-label="Assentamento" className={SELETOR} value={assentamento} onChange={(e) => mudar({ assentamento: e.target.value, gleba: null })}><option value="">Assentamento</option>{(lugares as any[]).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        {glebasDaqui.length > 0 && <select aria-label="Gleba" className={SELETOR} value={gleba} onChange={(e) => mudar({ gleba: e.target.value })}><option value="">Gleba</option>{glebasDaqui.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}
        <select aria-label="Para onde distribui" className={SELETOR} value={distribui} onChange={(e) => mudar({ distribui: e.target.value })}><option value="">Distribui para</option>{DESTINOS.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select>
        <Button variant="outline" className="vivo-tecla h-12 flex-[1_1_150px] bg-card text-base sm:flex-none" aria-pressed={mapa} onClick={() => mudar({ ver: mapa ? null : 'mapa' })}>{mapa ? <><List aria-hidden className="mr-2 h-5 w-5" />Ver em lista</> : <><Mapa aria-hidden className="mr-2 h-5 w-5" />Ver no mapa</>}</Button>
      </div>

      {lista.isError && <Falhou tentar={() => { void lista.refetch(); void ultimos.refetch(); }} texto={dados ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar os produtores. Nada foi apagado.'} />}
      {mapa ? <NoMapa filtros={filtros} abrir={abrir} />
        : !dados ? !lista.isError && <div role="status" aria-label="Carregando os produtores" className="pro-lista">{[1, 2, 3, 4, 5, 6].map((n) => <Skeleton key={n} className="h-[152px] rounded-2xl" />)}</div>
        : parado ? (
          <>
            {!!ultimos.data?.itens.length && <section><h2 className="mb-2.5 text-[19px] font-bold tracking-tight">Abertos por último</h2>{cartoes(ultimos.data.itens)}</section>}
            {itens.length > 0 ? <section><h2 className="mb-2.5 text-[19px] font-bold tracking-tight">Cadastrados por último</h2>{cartoes(itens.slice(0, 3))}</section> : <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Nenhum produtor cadastrado ainda.</p>}
            {(quadros?.todos ?? 0) > 3 && <Button variant="outline" className="vivo-tecla h-12 w-full bg-card text-base sm:w-auto" onClick={() => mudar({ so: 'todos' })}>Ver os {inteiro(quadros!.todos)} produtores</Button>}
          </>
        ) : !itens.length ? (
          <div className="grid justify-items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-8 text-center">
            <p>Ninguém encontrado{busca && ` com "${busca}"`}.</p>
            {busca && <Button className="vivo-tecla h-auto min-h-12 whitespace-normal text-base" onClick={() => setEditando({ p: null, nome: nomeNovo })}>Cadastrar {nomeNovo || 'um produtor'}</Button>}
          </div>
        ) : (
          <section aria-busy={lista.isPlaceholderData} className={cn('transition-opacity duration-200', lista.isPlaceholderData && 'opacity-60')}>
            <h2 className="mb-2.5 text-[19px] font-bold tracking-tight" aria-live="polite">{inteiro(dados.total)} {dados.total === 1 ? 'produtor' : 'produtores'}</h2>
            {cartoes(itens)}
            {itens.length < dados.total && <Button variant="outline" className="vivo-tecla mt-4 h-12 w-full bg-card text-base sm:w-auto" disabled={lista.isPlaceholderData} onClick={() => setLimite((n) => n + LOTE)}>Mostrar mais (faltam {inteiro(dados.total - itens.length)})</Button>}
          </section>
        )}

      <Janela aberta={!!id} fechar={fechar} de={de.current} titulo={nome}>
        {id && <div className="pro"><Ficha key={id} id={id} editar={(p, foco) => setEditando({ p: paraFormulario(p), foco })} pedir={() => pedir(id)} fechar={() => { setAbertos(guardarAberto(id, true)); fechar(); }} trocar={(x) => { if (x !== id) mudar({ produtor: x }); }} /></div>}
      </Janela>
      {varios && <ExcluirVarios fechar={() => setVarios(false)} />}
      {editando && <ProducerForm open comDistribui onOpenChange={(o) => { if (!o) setEditando(null); }} producer={editando.p as any} nomeInicial={editando.nome} foco={editando.foco} {...opcoes} onSubmit={salvar} />}
    </div>
  );
}

export default function ProducersPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><ProdutoresAntigo usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Balcao usarAntiga={() => trocar(true)} /></AppLayout>;
}
