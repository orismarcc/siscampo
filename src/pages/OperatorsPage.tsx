import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileDown, Loader2, MoreHorizontal, Plus, Search } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/colaboradores/colaboradores.css';
import { Janela } from '@/components/analises/Janela';
import { Cadastros, type Pedido } from '@/components/colaboradores/Cadastros';
import { Ficha, type Relatorio } from '@/components/colaboradores/Ficha';
import { Etiqueta, Foto, Partes } from '@/components/colaboradores/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Casas, Contorno, NumeroVivo, semMovimento, useMoldura } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { servicosDe, useIndicadores, useResumoColaboradores } from '@/hooks/useColaboradores';
import { useMotoristas } from '@/hooks/useMotoristas';
import { useAdminUsers, useOperators, useProfilesMap } from '@/hooks/useOperatorData';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { useDemandTypes, useResponsibleTechnicians, useSettlements } from '@/hooks/useSupabaseData';
import { useToast } from '@/hooks/use-toast';
import { inteiro } from '@/lib/analises';
import { GRUPOS, doGrupo, emAberto, indicacoes, montarPessoas, naSituacao, procurar, servicosParados, somaIndicacoes, type Grupo, type Pessoa, type Situacao } from '@/lib/colaboradores';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const ColaboradoresAntigo = telaSobDemanda(() => import('@/pages/ColaboradoresAntigo') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:colaboradores';
const QUADROS: { id: Situacao; nome: string; tom: string }[] = [{ id: 'ativos', nome: 'Ativos', tom: 'verde' }, { id: 'desativados', nome: 'Desativados', tom: 'cinza' }, { id: 'parados', nome: 'Desativados com serviço', tom: 'ambar' }];
const MOSTRAR = [['total', 'Indicações', 'lilas'], ['feitos', 'Finalizadas', 'verde'], ['execucao', 'Em execução', 'azul'], ['esperando', 'Esperando', 'ambar'], ['cancelados', 'Canceladas', 'cinza']] as const;
type Mostrar = (typeof MOSTRAR)[number][0];
const valor = (p: Pessoa, m: Mostrar) => (m === 'total' ? indicacoes(p.numeros) : p.numeros?.[m] ?? 0);

/** A ficha fica ao lado da lista quando há largura; senão abre por cima. */
const LARGA = '(min-width: 1100px)', midia = () => (typeof window.matchMedia === 'function' ? window.matchMedia(LARGA) : null);
const useLarga = () => useSyncExternalStore((f) => { const m = midia(); m?.addEventListener?.('change', f); return () => m?.removeEventListener?.('change', f); }, () => midia()?.matches ?? false);

function NaLista({ p, i, atual, abrir }: { p: Pessoa; i: number; atual: boolean; abrir: (p: Pessoa, de: HTMLElement) => void }) {
  const parados = servicosParados(p), abertos = emAberto(p.numeros);
  return (
    <li style={{ '--i': i } as CSSProperties} className="[&+li]:border-t-[1.5px]">
      <button type="button" className="col-pessoa" aria-current={atual || undefined} onClick={(e) => abrir(p, e.currentTarget)}>
        <Foto p={p} tamanho={48} id={p.chave} />
        <span className="min-w-0 flex-1"><span className="block break-words font-semibold leading-snug">{p.nome}</span>
          <span className="block text-sm text-foreground/75">{p.grupo === 'operador' && p.numeros ? `${inteiro(p.numeros.feitos)} ${p.numeros.feitos === 1 ? 'finalizado' : 'finalizados'}${abertos ? `, ${inteiro(abertos)} em aberto` : ''}` : p.funcao}</span></span>
        {parados > 0 ? <Etiqueta tom="ambar">{inteiro(parados)} {parados === 1 ? 'parado' : 'parados'}</Etiqueta> : !p.ativo && <Etiqueta tom="cinza">Desativado</Etiqueta>}
      </button>
    </li>
  );
}

function Cartao({ p, i, atual, mostrar, abrir }: { p: Pessoa; i: number; atual: boolean; mostrar: Mostrar; abrir: (p: Pessoa, de: HTMLElement) => void }) {
  const [, nome, tom] = MOSTRAR.find((m) => m[0] === mostrar)!, v = valor(p, mostrar), n = p.numeros;
  return (
    <li style={{ '--i': i } as CSSProperties} className="flex">
      <button type="button" className="col-cartao w-full" aria-current={atual || undefined} onClick={(e) => abrir(p, e.currentTarget)}>
        {atual && <Contorno />}
        <span className="flex items-center gap-3"><Foto p={p} tamanho={68} id={p.chave} /><span className="min-w-0"><span className="block break-words font-bold leading-snug">{p.nome}</span><span className="block text-sm text-foreground/75">{p.funcao}</span></span></span>
        <span className="mt-auto flex items-baseline gap-2" data-tom={tom}><b className="text-[26px] leading-none tracking-tight">{n ? <NumeroVivo texto={inteiro(v)} /> : '–'}</b><span className="text-[15px]">{v !== 1 ? nome.toLowerCase() : mostrar === 'total' ? 'indicação' : nome.toLowerCase().replace(/s$/, '')}</span>{!p.ativo && <span className="ml-auto text-sm text-foreground/75">Desativado</span>}</span>
        {n && indicacoes(n) > 0 && <Partes n={n} />}
      </button>
    </li>
  );
}

function Colaboradores({ usarAntiga }: { usarAntiga: () => void }) {
  const { isAssistente, isFullAdmin } = useAuth(), { toast } = useToast(), larga = useLarga();
  const [url, setUrl] = useSearchParams(), [busca, setBusca] = useState(''), [mostrar, setMostrar] = useState<Mostrar>('total');
  const grupo = GRUPOS.find((g) => g.id === url.get('grupo'))?.id ?? null, situacao = QUADROS.find((q) => q.id === url.get('situacao'))?.id ?? null;
  // Grupo, situação e pessoa ficam no endereço: voltar de um atendimento traz a ficha como estava.
  const mudar = (novo: Record<string, string | null>) => setUrl((u) => { const q = new URLSearchParams(u); Object.entries(novo).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v))); return q; }, { replace: true });

  const admins = useAdminUsers(), operadores = useOperators(), tecnicos = useResponsibleTechnicians(), motoristas = useMotoristas(), indicadores = useIndicadores(), resumo = useResumoColaboradores();
  const { data: perfis } = useProfilesMap(), { data: tipos = [] } = useDemandTypes(), { data: lugares = [] } = useSettlements();
  usePainelAoVivo();
  const fontes = { equipe: admins, operador: operadores, tecnico: tecnicos, motorista: motoristas, indica: indicadores };
  const pessoas = useMemo(() => montarPessoas({ admins: admins.data ?? [], operadores: operadores.data ?? [], tecnicos: (tecnicos.data as any[]) ?? [], motoristas: motoristas.data ?? [], indicadores: indicadores.data ?? [], perfis: perfis as any, resumo: resumo.data }),
    [admins.data, operadores.data, tecnicos.data, motoristas.data, indicadores.data, perfis, resumo.data]);
  const usadas = GRUPOS.filter((g) => (grupo ? g.id === grupo : g.id !== 'indica'));
  const carregando = usadas.some((g) => fontes[g.id].isLoading), falhas = [...usadas.map((g) => fontes[g.id]), resumo].filter((q) => q.isError);

  const indica = grupo === 'indica', doTipo = doGrupo(pessoas, grupo), lista = procurar(doTipo.filter((p) => indica || naSituacao(p, situacao)), busca);
  const emCartoes = indica ? [...lista].sort((a, b) => Number(b.ativo) - Number(a.ativo) || valor(b, mostrar) - valor(a, mostrar) || a.nome.localeCompare(b.nome, 'pt-BR')) : [];
  const blocos = indica ? [] : GRUPOS.map((g) => ({ ...g, l: lista.filter((p) => p.grupo === g.id) })).filter((g) => g.l.length);
  const pedida = pessoas.find((p) => p.chave === url.get('pessoa')) ?? null, escolhida = pedida ?? (larga ? (indica ? emCartoes[0] : blocos[0]?.l[0]) ?? null : null);
  const soma = somaIndicacoes(doTipo), quantos = (s: Situacao) => doTipo.filter((p) => naSituacao(p, s)).length;

  const de = useRef<HTMLElement | null>(null), [pedido, setPedido] = useState<Pedido | null>(null), [gerando, setGerando] = useState(false);
  const abrir = (p: Pessoa, origem: HTMLElement) => { de.current = origem; mudar({ pessoa: p.chave }); };
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', `${grupo}/${pessoas.length}`);

  // No celular a faixa rola de lado: o grupo escolhido fica sempre à vista.
  useEffect(() => { const f = caixa.current?.parentElement, b = caixa.current?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (f && b) f.scrollTo?.({ left: b.offsetLeft - (f.clientWidth - b.offsetWidth) / 2, behavior: semMovimento() ? 'auto' : 'smooth' }); }, [grupo, caixa, pessoas.length]);

  const gerar = async (fazer: () => Promise<void>) => {
    setGerando(true);
    try { await fazer(); } catch { toast({ title: 'Não foi possível gerar o relatório', description: 'Confira a internet e tente de novo.', variant: 'destructive' }); } finally { setGerando(false); }
  };
  const relatorio = (r: Relatorio, p: Pessoa) => gerar(async () => {
    const l = await servicosDe(p.grupo === 'operador' ? 'operator_id' : p.grupo === 'tecnico' ? 'responsible_technician_id' : 'indicado_por', p.id);
    if (p.grupo !== 'operador') { const { baixarPdfDaPessoa } = await import('@/lib/pessoaPdf'); return baixarPdfDaPessoa(p, l, r === 'ano' ? new Date().getFullYear() : null); }
    const { generateExecutiveReport } = await import('@/lib/executiveReportPdf'), feitos = r === 'feitos', abertos = l.filter((s) => s.status !== 'completed' && s.status !== 'cancelled'), n = p.numeros!;
    generateExecutiveReport({
      services: feitos ? l : abertos, deliveries: [], producers: [], demandTypes: tipos as any[], settlements: lugares as any[], category: 'all', settlementId: 'all', servicesOnly: true,
      includeDamRevenue: feitos && isFullAdmin, scope: feitos ? 'completed' : 'active',
      operator: { name: p.nome, extraKpis: feitos ? [{ label: 'Dias de operação', value: String(n.dias) }, { label: 'Assentamentos atendidos', value: String(n.lugares) }]
        : [{ label: 'Em execução', value: String(abertos.filter((s) => s.status === 'in_progress').length) }, { label: 'Assentamentos', value: String(new Set(abertos.map((s) => s.settlement_id).filter(Boolean)).size) }] },
    });
  });
  const podeCadastrar = (g: Grupo) => (g === 'equipe' ? isFullAdmin : g === 'indica' ? !isAssistente : true);
  const ficha = escolhida && <Ficha key={escolhida.chave} p={escolhida} agir={(acao, pessoa) => setPedido({ acao, pessoa })} relatorio={relatorio} gerando={gerando} />;

  return (
    <div className="col space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex-[1_0_170px] text-2xl font-bold tracking-tight sm:text-[28px]">Colaboradores</h1>
        <div className="flex gap-2">
          {grupo ? podeCadastrar(grupo) && <Button className="vivo-tecla h-12 px-4 text-base" onClick={() => setPedido({ novo: grupo })}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Cadastrar</Button> : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button className="vivo-tecla h-12 px-4 text-base"><Plus aria-hidden className="mr-1.5 h-5 w-5" />Cadastrar</Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">{GRUPOS.filter((g) => podeCadastrar(g.id)).map((g) => <DropdownMenuItem key={g.id} className="min-h-11 text-[15px]" onSelect={() => setPedido({ novo: g.id })}>{g.um}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>
          )}
          {indica && <Button variant="outline" className="vivo-tecla h-12 bg-card px-4 text-base" disabled={gerando || !soma.total} onClick={() => gerar(async () => (await import('@/lib/pessoaPdf')).baixarPdfDasIndicacoes(doTipo))}>{gerando ? <Loader2 aria-hidden className="mr-1.5 h-5 w-5 animate-spin" /> : <FileDown aria-hidden className="gesto-desce mr-1.5 h-5 w-5" />}Relatório</Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Colaboradores antigo</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="col-rolagem -mx-1 overflow-x-auto px-1 pb-1">
        <div ref={caixa} role="group" aria-label="Grupo" className="relative flex w-max gap-1 rounded-2xl border-[1.5px] bg-card p-1">
          <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-1 left-0 rounded-xl bg-primary" />
          {[{ id: null, nome: 'Todos' }, ...GRUPOS].map((g) => (
            <button key={g.nome} type="button" aria-pressed={grupo === g.id} onClick={() => { setBusca(''); mudar({ grupo: g.id, situacao: null, pessoa: null }); }} className={cn('relative min-h-11 whitespace-nowrap rounded-xl px-3.5 text-[15px] font-semibold transition-colors', grupo === g.id ? 'text-primary-foreground' : 'text-foreground')}>
              {g.nome} <span className="font-normal tabular-nums">{(g.id ? fontes[g.id].data : !carregando || grupo) ? doGrupo(pessoas, g.id).length : ''}</span>
            </button>))}
        </div>
      </div>

      {falhas.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4">
          <p className="flex-[1_1_240px] font-semibold">Não foi possível carregar tudo. Nenhum cadastro foi apagado, só a lista está incompleta.</p>
          <Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => falhas.forEach((q) => q.refetch())}>Tentar de novo</Button>
        </div>
      )}

      {indica ? (
        <Casas>{MOSTRAR.map(([id, nome, tom]) => (
          <button key={id} type="button" data-tom={tom} aria-pressed={mostrar === id} onClick={() => setMostrar(id)} className="vivo-casa an-aperta min-h-[72px] px-4 py-2.5 text-left transition-colors">
            <b className="block text-[24px] leading-tight tracking-tight">{resumo.data && indicadores.data ? <NumeroVivo texto={inteiro(soma[id])} /> : '–'}</b><span className="flex items-center gap-2 text-[15px]"><span className="col-ponto" aria-hidden />{nome}</span>
          </button>))}</Casas>
      ) : (
        <Casas>{QUADROS.filter((q) => q.id !== 'parados' || !grupo || grupo === 'operador').map((q) => (
          <button key={q.id} type="button" data-tom={q.tom} aria-pressed={situacao === q.id} onClick={() => mudar({ situacao: situacao === q.id ? null : q.id, pessoa: null })} className="vivo-casa an-aperta min-h-[72px] px-4 py-2.5 text-left transition-colors">
            <b className="block text-[24px] leading-tight tracking-tight">{carregando || (q.id === 'parados' && !resumo.data) ? '–' : <NumeroVivo texto={inteiro(quantos(q.id))} />}</b><span className="flex items-center gap-2 text-[15px]"><span className="col-ponto" aria-hidden />{q.nome}</span>
          </button>))}</Casas>
      )}

      <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1.15fr)_minmax(400px,1fr)]">
        <div className="min-w-0 space-y-4">
          <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar pelo nome" placeholder="Procurar pelo nome" className="h-12 rounded-xl border-[1.5px] bg-card pl-11 text-base" /></div>
          {carregando && !lista.length ? <div role="status" aria-label="Carregando os colaboradores" className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[68px] rounded-xl" />)}</div>
            : !lista.length ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center text-foreground/75">{busca ? `Nada encontrado com "${busca}".` : situacao === 'parados' ? 'Nenhum serviço preso com quem saiu.' : situacao === 'desativados' ? 'Ninguém desativado aqui.' : 'Ninguém cadastrado ainda.'}</p>
            : indica ? <ul key={`${mostrar}${busca}`} className="col-surge grid gap-3 sm:grid-cols-2">{emCartoes.map((p, i) => <Cartao key={p.chave} p={p} i={i} atual={p.chave === escolhida?.chave} mostrar={mostrar} abrir={abrir} />)}</ul>
            : blocos.map((g) => (
              <section key={`${g.id}${situacao}`} className="vivo-entra overflow-hidden rounded-2xl border-[1.5px] bg-card" aria-label={g.nome}>
                <h2 className="vivo-faixa flex items-center border-b-[1.5px] px-4 py-2.5 text-[17px] font-bold">{g.nome}<span className="ml-auto text-[15px] font-normal text-foreground/75">{g.l.length}</span></h2>
                <ul className="col-surge">{g.l.map((p, i) => <NaLista key={p.chave} p={p} i={i} atual={p.chave === escolhida?.chave} abrir={abrir} />)}</ul>
              </section>))}
        </div>
        {larga && escolhida && <aside aria-label={`Ficha de ${escolhida.nome}`} className="col-rolagem sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-2xl border-[1.5px] bg-card p-5">{ficha}</aside>}
      </div>

      {!larga && <Janela aberta={!!pedida} fechar={() => mudar({ pessoa: null })} de={de.current} titulo={GRUPOS.find((g) => g.id === pedida?.grupo)?.um ?? 'Ficha'}><div className="col">{pedida && ficha}</div></Janela>}
      <Cadastros pedido={pedido} pessoas={pessoas} fechar={() => setPedido(null)} />
    </div>
  );
}

export default function OperatorsPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><ColaboradoresAntigo usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Colaboradores usarAntiga={() => trocar(true)} /></AppLayout>;
}
