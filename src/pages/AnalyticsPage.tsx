import { Suspense, lazy, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarRange, ChevronRight, FileDown, Fuel, HandCoins, LandPlot, Layers, MapPin, MoreHorizontal, SearchCheck, Timer, Users, Wrench, X } from 'lucide-react';
import '@/components/analises/analises.css';
import { AssociacoesNoMunicipioCard } from '@/components/analytics/AssociacoesNoMunicipioCard';
import { MapaDemandaCard } from '@/components/demanda/MapaDemandaCard';
import { JanelaEntregas, JanelaManutencoes, JanelaPedidos, JanelaServicos } from '@/components/analises/Detalhes';
import { BarraFina, Colunas, Comparacao, ListaDeBarras, Quadro, useDesliza } from '@/components/analises/Graficos';
import { Relatorio } from '@/components/analises/Relatorio';
import { DEMAND_CATEGORIES } from '@/components/forms/DemandTypeForm';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Casas, Composicao, Destaque, DestaqueLinha, DestaqueNumero, DestaqueTraco, NumeroVivo, semMovimento, useMoldura } from '@/components/vivo';
import { useAnalises } from '@/hooks/useAnalises';
import { usePainelAoVivo } from '@/hooks/usePainel';
import {
  CALCARIO, INSUMOS, MEDIDAS, PATRULHA, VISITA, ateHoje, chaves, comUnidade, contaEntregas, diasParados, entregasValem, filtrar, filtrarEntregues, inteiro, manchete, nomeDoFiltro, porMes, primeiro, produtores, quantia, quemFez,
  ranking, soma, tempoParado, umaCasa, type Dimensao, type Feito, type Filtro, type Medida,
} from '@/lib/analises';
import { MESES } from '@/lib/painel';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const AnalisesAntiga = telaSobDemanda(() => import('@/pages/AnalisesAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const Economia = lazy(() => import('@/components/analytics/EconomiaProdutorCard').then((m) => ({ default: m.EconomiaProdutorCard })));
const VISUAL = 'siscampo:analises';
const CATEGORIAS: Record<string, string> = { ...Object.fromEntries(DEMAND_CATEGORIES.map((c) => [c.value, c.label])), [CALCARIO]: 'Logística de Calcário', '': 'Outros serviços' };
const OPERACOES: [string, string][] = [['pc', 'PC'], ['grade', 'Grade'], ['pa_carregadeira', 'Pá Carregadeira'], ['rocadeira', 'Roçadeira']];

const CASA = 'an-aperta flex min-h-[68px] items-center gap-2 px-4 py-2.5 text-left text-[15px] leading-snug transition-colors hover:!bg-[color:var(--an-suave)]';
const GASTO = 'an-aperta px-4 py-3.5 text-left transition-colors enabled:hover:!bg-[color:var(--an-suave)]';

/** Botões lado a lado com a moldura que desliza até o escolhido. */
function Escolha<T extends string>({ nome, opcoes, valor, mudar }: { nome: string; opcoes: [T, string][]; valor: T; mudar: (v: T) => void }) {
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', `${valor}/${opcoes.length}`);
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3" role="group" aria-label={nome}>
      <span className="w-16 font-semibold" aria-hidden>{nome}</span>
      <div ref={caixa} className="relative flex w-full rounded-xl bg-muted p-1 sm:w-auto">
        <span ref={moldura} aria-hidden className="vivo-moldura absolute inset-y-1 left-0 rounded-lg bg-primary" />
        {opcoes.map(([id, rotulo]) => (
          <button key={id} type="button" aria-pressed={valor === id} onClick={() => mudar(id)} className={cn('relative min-h-11 flex-1 whitespace-nowrap rounded-lg px-2.5 text-[15px] font-semibold transition-colors sm:flex-none sm:px-5', valor === id ? 'text-primary-foreground' : 'text-foreground/80')}>{rotulo}</button>
        ))}
      </div>
    </div>
  );
}

function CartaoDoAno({ titulo, legenda, numero, valor, fora, partes, tocar, children }: { titulo: string; legenda: string; numero: string; valor: number; fora?: boolean; partes?: number[]; tocar: (de: HTMLElement) => void; children: ReactNode }) {
  return (
    <div className={cn('an-cartao relative transition-opacity', fora && 'opacity-45')}>
      <Destaque valor={valor} className="h-full">
        <h2 className="text-[19px] font-bold leading-tight">
          {/* O botão cobre o cartão todo. */}
          <button type="button" disabled={fora} onClick={(e) => tocar(e.currentTarget.closest<HTMLElement>('.an-cartao')!)} className="text-left after:absolute after:-inset-[2.5px] after:z-[3] after:rounded-2xl focus-visible:!outline-none focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:outline-offset-2 focus-visible:after:outline-[hsl(38_92%_45%)]">{titulo}</button>
        </h2>
        <DestaqueNumero texto={fora ? '–' : numero} legenda={legenda} />
        {partes && !fora && partes.some((n) => n > 0) ? <Composicao partes={partes.map((n, cor) => ({ cor, valor: n }))} /> : <DestaqueTraco />}
        <dl className="mb-2">{children}</dl>
        <span aria-hidden className={cn('-mx-4 -mb-2 mt-auto flex min-h-12 items-center gap-1 border-t px-4 font-bold text-primary sm:-mx-5 sm:px-5', fora && 'invisible')}>Ver detalhes<ChevronRight className="vivo-gesto gesto-anda h-5 w-5" /></span>
      </Destaque>
    </div>
  );
}

type Aberta = { tipo: 'servicos'; extra: Filtro; medida: Medida; titulo: string } | { tipo: 'entregas' | 'pedidos' | 'manutencoes' | 'relatorio' };
const FILTROS: Record<string, keyof Filtro> = { mes: 'mes', categoria: 'categoria', servico: 'tipo', lugar: 'lugar', quem: 'quem' };

function Analises({ usarAntiga }: { usarAntiga: () => void }) {
  const anoAtual = new Date().getFullYear();
  // As escolhas ficam no endereço: voltar de Atendimentos traz a tela como estava.
  const [url, setUrl] = useSearchParams();
  const pedido = Number(url.get('ano')) || anoAtual;
  const { data, base, isError, refetch, isPlaceholderData } = useAnalises(pedido);
  usePainelAoVivo();
  const ano = data?.ano ?? pedido;
  const medida: Medida = (Object.keys(MEDIDAS) as Medida[]).find((m) => m === url.get('mostrar')) ?? 'n';
  const filtro = useMemo(() => {
    const f: Filtro = {};
    Object.entries(FILTROS).forEach(([p, k]) => { const v = url.get(p); if (v === null) return; if (k === 'mes') { const m = Number(v) - 1; if (m >= 0 && m < 12) f.mes = m; } else f[k] = v; });
    return f;
  }, [url]);
  const mudar = (novo: Record<string, string | null>) => setUrl((u) => { const q = new URLSearchParams(u); Object.entries(novo).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v))); return q; }, { replace: true });
  const ligar = (f: Filtro) => mudar(Object.fromEntries(Object.entries(FILTROS).filter(([, k]) => f[k] !== undefined).map(([p, k]) => [p, k === 'mes' ? String(f.mes! + 1) : String(f[k])])));
  const tirar = (k: keyof Filtro) => mudar({ [Object.keys(FILTROS).find((p) => FILTROS[p] === k)!]: null });

  const topo = useRef<HTMLDivElement>(null), de = useRef<HTMLElement | null>(null);
  const [janela, setJanela] = useState<Aberta | null>(null), [aberta, setAberta] = useState(false);
  const abrir = (j: Aberta, origem: HTMLElement) => { de.current = origem; setJanela(j); setAberta(true); };
  const fechar = () => setAberta(false);

  // Nomes de um ano continuam conhecidos ao trocar para outro em que o item não aparece.
  const vistos = useRef({ lugar: new Map<string, string>(), tipo: new Map<string, string>(), quem: new Map<string, string>() });
  if (base) (['lugar', 'tipo', 'quem'] as const).forEach((k) => base.nomes[k].forEach((v, i) => vistos.current[k].set(i, v)));
  const nomeF = (k: keyof Filtro, f: Filtro) => nomeDoFiltro(k, f, vistos.current, CATEGORIAS);
  const servicos = (extra: Filtro, origem: HTMLElement, m: Medida = medida) => abrir({ tipo: 'servicos', extra, medida: m, titulo: chaves(extra).map((k) => nomeF(k, extra)).join(', ') || MEDIDAS[m].nome }, origem);

  const ligados = chaves(filtro).map((chave) => ({ chave, nome: nomeF(chave, filtro) }));
  const conta = useMemo(() => {
    if (!base) return null;
    const a = filtrar(base.feitos, ano, filtro), antes = filtrar(base.feitos, ano - 1, filtro), b = ateHoje(antes, ano), v = (x: Feito) => x[medida];
    const temAntes = base.feitos.some((x) => x.ano === ano - 1);
    const lista = (k: 'lugar' | 'tipo') => ranking(a, temAntes ? b : null, (x) => x[k], v, base.nomes[k]);
    const lugares = lista('lugar');
    const e = entregasValem(filtro) ? filtrarEntregues(base.entregues, ano, filtro) : null;
    return { a, antes, b, temAntes, lugares, tipos: lista('tipo'), pessoas: quemFez(a, base.nomes.quem), mensal: porMes(a, v), mensalAntes: temAntes ? porMes(antes, v) : null, e,
      quadro: lugares.filter((l) => l.valor).map((l) => ({ id: l.id, nome: l.nome, meses: porMes(a.filter((x) => x.lugar === l.id), v), total: l.valor })) };
  }, [base, ano, filtro, medida]);
  const tabela = useDesliza<HTMLDivElement>(conta?.pessoas.map((p) => p.id).join() ?? '');

  const cabecalho = (
    <header className="flex flex-wrap items-center gap-2">
      <h1 className="flex-[1_0_104px] text-2xl font-bold tracking-tight sm:text-[28px]">Análises</h1>
      <Select value={String(pedido)} onValueChange={(v) => mudar({ ano: v === String(anoAtual) ? null : v })}>
        <SelectTrigger aria-label="Ano" className="vivo-tecla h-12 w-[88px] bg-card font-semibold sm:w-24"><SelectValue /></SelectTrigger>
        <SelectContent>{[...new Set([anoAtual, pedido, ...(data?.anos ?? [])])].sort((a, b) => b - a).map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
      </Select>
      <Button variant="outline" className="vivo-tecla h-12 bg-card px-3 text-base sm:px-4" disabled={!conta} onClick={(e) => abrir({ tipo: 'relatorio' }, e.currentTarget)}><FileDown className="gesto-desce mr-2 hidden h-5 w-5 sm:block" aria-hidden />Relatório</Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar as Análises antigas</DropdownMenuItem></DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
  const falha = isError && (
    <div role="alert" className="rounded-xl border bg-card p-6 text-center">
      <p className="font-semibold">{data ? 'Sem conexão: estes são os últimos números carregados.' : 'Não foi possível carregar as Análises.'}</p>
      <Button variant="outline" className="mt-3" onClick={() => refetch()}>Tentar de novo</Button>
    </div>
  );
  if (!data || !base || !conta) return (
    <div className="space-y-5">{cabecalho}{falha || (
      <div role="status" aria-label="Carregando as Análises" className="space-y-5"><div className="grid gap-3 md:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-44 rounded-xl" />)}</div><Skeleton className="h-80 rounded-xl" /></div>
    )}</div>
  );

  const { a, b, antes, e } = conta, total = soma(a, medida), nomeMed = MEDIDAS[medida].nome;
  const categoria = (c: string, y = a) => y.filter((x) => x.categoria === c), semTipo = filtro.tipo === undefined && filtro.categoria === undefined;
  const pat = categoria(PATRULHA), cal = categoria(CALCARIO), op = new Map(data.tipos.map((t) => [t.id, t.op ?? (/ro[çc]adeira/i.test(t.nome) ? 'rocadeira' : null)]));
  const porOp = OPERACOES.map(([id, nome]) => [nome, pat.filter((x) => op.get(x.tipo) === id).length] as const), outros = pat.length - porOp.reduce((t, x) => t + x[1], 0);
  const patVale = semTipo || pat.length > 0 || filtro.categoria === PATRULHA, calVale = semTipo || cal.length > 0 || filtro.categoria === CALCARIO;
  const mesesContados = ano === anoAtual ? new Date().getMonth() + 1 : 12, porMesTxt = (n: number) => umaCasa(n / mesesContados);
  const restantes = [...new Set(a.map((x) => x.categoria))].filter((c) => c !== PATRULHA && c !== CALCARIO).sort((x, y) => (x === VISITA ? -1 : y === VISITA ? 1 : categoria(y).length - categoria(x).length));
  const divisoes: [Dimensao, string][] = [...(filtro.mes === undefined ? [['mes', 'Mês'] as [Dimensao, string]] : []), ...(filtro.tipo === undefined ? [['tipo', 'Serviço'] as [Dimensao, string]] : [])];
  const dividir = divisoes.find((d) => d[0] === url.get('dividir'))?.[0] ?? divisoes[0]?.[0] ?? 'mes';
  const frase = !total ? 'Nada registrado com essa escolha' : !divisoes.length ? `${medida === 'n' ? `${inteiro(total)} ${total === 1 ? 'serviço feito' : 'serviços feitos'}` : comUnidade(total, medida)}`
    : dividir === 'mes' ? manchete(conta.mensal.map((valor, m) => ({ nome: MESES[m], valor })), medida, true) : manchete(conta.tipos, medida, false);
  const lider = primeiro(conta.lugares), reais = conta.pessoas.filter((p) => p.id), campeao = reais.length > 1 && reais[0].servicos > reais[1].servicos ? reais[0] : null;
  const manut = data.manutencoes, dias = manut.reduce((t, m) => t + diasParados(m), 0);
  const usar = (extra: Filtro) => { fechar(); ligar(extra); setTimeout(() => topo.current?.scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' }), 180); };
  const comum = { aberta, fechar, de: de.current, base, ano, filtro };

  return (
    <div className="an scroll-mt-20 space-y-4" ref={topo}>
      {cabecalho}{falha}
      <div className="an-ligados sticky top-[calc(4.5rem+env(safe-area-inset-top))] z-20" data-on={ligados.length > 0} aria-live="polite"><div>
        {ligados.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-foreground px-3 py-2 text-background shadow-lg">
            <span className="mr-1">Olhando só:</span>
            {ligados.map((f) => <button key={f.chave} type="button" onClick={() => tirar(f.chave)} aria-label={`Tirar ${f.nome}`} className="an-aperta flex min-h-11 items-center gap-2 rounded-full bg-[#ffd24a] px-3.5 text-left font-semibold text-[#251c00]">{f.nome}<X className="h-4 w-4 shrink-0" aria-hidden /></button>)}
            {ligados.length > 1 && <button type="button" onClick={() => mudar(Object.fromEntries(Object.keys(FILTROS).map((k) => [k, null])))} className="ml-auto min-h-11 px-2 font-semibold underline underline-offset-4">Limpar tudo</button>}
          </div>
        )}
      </div></div>

      <div className={cn('transition-opacity', isPlaceholderData && 'opacity-60')} aria-busy={isPlaceholderData}>
        <div className="grid gap-3 md:grid-cols-3">
          <CartaoDoAno titulo="Patrulha Mecanizada" legenda="serviços feitos" numero={inteiro(pat.length)} valor={pat.length} fora={!patVale} partes={[...porOp.map((x) => x[1]), outros]}
            tocar={(o) => abrir({ tipo: 'servicos', extra: filtro.tipo ? {} : { categoria: PATRULHA }, medida: 'n', titulo: 'Patrulha Mecanizada' }, o)}>
            {porOp.map(([nome, n], i) => <DestaqueLinha key={nome} nome={nome} cor={i}>{patVale ? inteiro(n) : '–'}</DestaqueLinha>)}
            {outros > 0 && <DestaqueLinha nome="Outros" cor={porOp.length}>{inteiro(outros)}</DestaqueLinha>}
          </CartaoDoAno>
          <CartaoDoAno titulo="Entregas" legenda={e && produtores(e) === 1 ? 'produtor atendido' : 'produtores atendidos'} numero={inteiro(e ? produtores(e) : 0)} valor={e ? produtores(e) : 0} fora={!e} tocar={(o) => abrir({ tipo: 'entregas' }, o)}>
            <DestaqueLinha nome="Entregas realizadas">{e ? inteiro(contaEntregas(e)) : '–'}</DestaqueLinha>
            <DestaqueLinha nome="Itens entregues">{e ? inteiro(e.reduce((t, x) => t + x.q, 0)) : '–'}</DestaqueLinha>
            <div className="hidden border-t md:[&:not(:empty)]:block">{base.entregues.some((x) => x.ano === ano - 1) && <DestaqueLinha nome={`Produtores em ${ano - 1}`}>{e ? inteiro(produtores(filtrarEntregues(base.entregues, ano - 1, filtro))) : '–'}</DestaqueLinha>}{filtro.mes === undefined && <DestaqueLinha nome="Entregas por mês, em média">{e ? porMesTxt(contaEntregas(e)) : '–'}</DestaqueLinha>}</div>
          </CartaoDoAno>
          <CartaoDoAno titulo="Logística de Calcário" legenda={produtores(cal) === 1 ? 'produtor atendido' : 'produtores atendidos'} numero={inteiro(produtores(cal))} valor={produtores(cal)} fora={!calVale}
            tocar={(o) => abrir({ tipo: 'servicos', extra: filtro.tipo ? {} : { categoria: CALCARIO }, medida: 'n', titulo: 'Logística de Calcário' }, o)}>
            <DestaqueLinha nome="Toneladas distribuídas">{calVale ? `${quantia(soma(cal, 't'), 't')} t` : '–'}</DestaqueLinha>
            <DestaqueLinha nome="Viagens feitas">{calVale ? inteiro(cal.length) : '–'}</DestaqueLinha>
            <div className="hidden border-t md:[&:not(:empty)]:block">{conta.temAntes && <DestaqueLinha nome={`Produtores em ${ano - 1}`}>{calVale ? inteiro(produtores(categoria(CALCARIO, antes))) : '–'}</DestaqueLinha>}{filtro.mes === undefined && <DestaqueLinha nome="Viagens por mês, em média">{calVale ? porMesTxt(cal.length) : '–'}</DestaqueLinha>}</div>
          </CartaoDoAno>
        </div>

        {(restantes.length > 0 || !ligados.length) && <Casas className="mt-3">
          {restantes.map((c) => <button key={c} type="button" onClick={(o) => abrir({ tipo: 'servicos', extra: filtro.tipo ? {} : { categoria: c }, medida: 'n', titulo: CATEGORIAS[c] ?? c }, o.currentTarget)} className={CASA}>
            <span className="min-w-0 flex-1"><b className="block text-[22px] leading-tight">{inteiro(categoria(c).length)}</b>{CATEGORIAS[c] ?? c}{c === INSUMOS && soma(categoria(c), 't') > 0 && `, ${quantia(soma(categoria(c), 't'), 't')} t`}</span><ChevronRight aria-hidden className="vivo-gesto gesto-anda h-5 w-5 shrink-0 text-primary" /></button>)}
          {!ligados.length && data.cadastrados.some((c) => c[0] === ano) && <button type="button" onClick={(o) => abrir({ tipo: 'pedidos' }, o.currentTarget)} className={CASA}><span className="min-w-0 flex-1"><b className="block text-[22px] leading-tight">{inteiro(data.cadastrados.filter((c) => c[0] === ano).reduce((t, c) => t + c[2], 0))}</b>Pedidos novos</span><ChevronRight aria-hidden className="vivo-gesto gesto-anda h-5 w-5 shrink-0 text-primary" /></button>}
        </Casas>}

        <Bloco className="mt-5" icone={CalendarRange} titulo={frase} pulso={`${ano}${medida}${dividir}${ligados.map((f) => f.nome).join()}`}
          legenda={total ? 'Toque em uma barra para ver os detalhes.' : ligados.length ? 'Tire um dos filtros para ver mais.' : `Ainda não há ${medida === 'n' ? 'serviços finalizados' : nomeMed.toLowerCase()} em ${ano}.`}>
          <div className="-mx-3.5 -mt-3.5 mb-4 flex flex-col gap-3 border-b-[1.5px] px-3.5 py-3 sm:-mx-5 sm:-mt-5 sm:px-5 lg:flex-row lg:flex-wrap lg:gap-x-10">
            <Escolha nome="Mostrar" valor={medida} mudar={(v) => mudar({ mostrar: v === 'n' ? null : v })} opcoes={(Object.keys(MEDIDAS) as Medida[]).map((m) => [m, MEDIDAS[m].nome])} />
            {divisoes.length > 1 && <Escolha nome="Dividir" valor={dividir} mudar={(v) => mudar({ dividir: v === 'mes' ? null : v })} opcoes={divisoes} />}
          </div>
          {(total > 0 || b.length > 0) && <Comparacao total={total} antes={conta.temAntes ? soma(b, medida) : null} ano={ano} medida={medida} />}
          {total > 0 && divisoes.length > 0 && <div key={dividir} className={cn('vivo-entra', dividir === 'tipo' && 'mt-6')}>{dividir === 'mes'
            ? <Colunas valores={conta.mensal} antes={conta.mensalAntes} ano={ano} medida={medida} tocar={(m, o) => servicos({ mes: m }, o)} />
            : <ListaDeBarras larga itens={conta.tipos} medida={medida} ano={ano} tocar={(id, o) => servicos({ tipo: id }, o)} />}</div>}
        </Bloco>

        {(a.length > 0 || b.length > 0) && <>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {filtro.lugar === undefined && total > 0 && (
              <Bloco icone={MapPin} titulo={lider ? `${lider.nome} recebeu mais` : 'Quanto cada lugar recebeu'} legenda={`${nomeMed} por assentamento${conta.temAntes ? `, comparando com ${ano - 1}` : ''}.`}>
                <ListaDeBarras itens={conta.lugares} medida={medida} ano={ano} tocar={(id, o) => servicos({ lugar: id }, o)} />
              </Bloco>
            )}
            {filtro.quem === undefined && a.length > 0 && (
              <Bloco icone={Users} titulo={campeao ? `${campeao.nome} fez mais serviços` : 'Quem fez os serviços'} legenda="Quantos serviços, em quantos dias de trabalho." corpo="p-0 sm:p-0">
                <div ref={tabela} className="an-tabela relative px-2 pb-2 sm:px-3.5 [&>*]:grid [&>*]:w-full [&>*]:grid-cols-[minmax(0,1fr)_68px_44px_58px] [&>*]:items-center [&>*]:gap-1 [&>*]:px-1.5">
                  <div className="py-2 text-right text-sm font-semibold text-foreground/70" aria-hidden><span className="text-left">Nome</span><span>Serviços</span><span>Dias</span><span>Por dia</span></div>
                  {conta.pessoas.map((p) => (
                    <button key={p.id} data-k={p.id} type="button" onClick={(o) => servicos({ quem: p.id }, o.currentTarget)} aria-label={`${p.nome}: ${p.servicos} serviços${p.id ? ` em ${p.dias} dias` : ''}. Ver detalhes`} className="min-h-[62px] border-t py-2 text-right tabular-nums">
                      <span className={cn('min-w-0 break-words pr-3 text-left', p.id ? 'font-semibold' : 'text-foreground/75')}>{p.nome}<BarraFina parte={p.servicos / Math.max(1, ...conta.pessoas.map((x) => x.servicos))} /></span><span>{inteiro(p.servicos)}</span><span>{p.id ? p.dias : ''}</span><span>{p.id ? umaCasa(p.porDia) : ''}</span>
                    </button>
                  ))}
                </div>
              </Bloco>
            )}
          </div>

          {conta.quadro.length > 0 && filtro.mes === undefined && (
            <Bloco className="mt-5" icone={Layers} titulo="Onde a máquina esteve em cada mês" corpo="p-2.5" legenda={`${medida === 'n' ? (semTipo ? 'Serviços por lugar e mês, contando as visitas técnicas.' : 'Serviços por lugar e mês.') : `${nomeMed} por lugar e mês.`} Toque em um quadradinho, lugar ou mês.`}>
              <Quadro key={`${ano}${chaves(filtro).map((k) => filtro[k]).join()}`} linhas={conta.quadro} medida={medida} tocar={(alvo, o) => servicos(alvo, o)} />
            </Bloco>
          )}

          <Bloco className="mt-5" icone={Fuel} titulo="O que foi gasto para fazer isso" legenda="Toque em um quadro para ver de onde veio.">
            <Casas>
              {([['h', 'de máquina trabalhando', Timer], ['l', 'de diesel', Fuel], ['ha', 'feitos na grade', LandPlot]] as [Medida, string, typeof Timer][]).map(([m, t, Icone]) => (
                <button key={m} type="button" onClick={(o) => servicos({}, o.currentTarget, m)} className={GASTO}><Icone aria-hidden className="vivo-gesto gesto-gira mb-2 h-6 w-6 text-primary" /><b className="block text-2xl leading-tight tracking-tight sm:text-[28px]"><NumeroVivo texto={comUnidade(soma(a, m), m)} /></b><span className="text-[15px]">{t}</span></button>
              ))}
              {!ligados.length && <button type="button" disabled={!manut.length} onClick={(o) => abrir({ tipo: 'manutencoes' }, o.currentTarget)} className={GASTO}><Wrench aria-hidden className="vivo-gesto gesto-gira mb-2 h-6 w-6 text-primary" /><b className="block text-2xl leading-tight tracking-tight sm:text-[28px]">{manut.length ? tempoParado(dias) : 'Nenhuma'}</b><span className="text-[15px]">{manut.length ? `com máquina parada, em ${manut.length === 1 ? 'uma manutenção' : `${manut.length} manutenções`}` : 'manutenção registrada'}</span></button>}
            </Casas>
          </Bloco>
        </>}

        <Bloco className="mt-5" icone={SearchCheck} titulo="Para olhar mais fundo" legenda="Abra só o que precisar." corpo="space-y-3">
          <Dobra titulo="Economia do produtor" legenda="quanto ele deixou de gastar com máquina particular">
            <Economia exercicioLabel={[ano, ...ligados.map((f) => f.nome)].join(' · ')} demandTypes={data.tipos.map((t) => ({ id: t.id, name: t.nome }))}
              services={a.map((x) => ({ status: 'completed', demand_type_id: x.tipo, worked_hours: x.horasTodas, producer_id: String(x.produtor), completed_at: `${x.ano}-${String(x.mes + 1).padStart(2, '0')}-${String(x.dia).padStart(2, '0')}` }))} />
          </Dobra>
          <MapaDemandaCard />
          {!ligados.length && <AssociacoesNoMunicipioCard servicosSecretaria={a.map((x) => ({ status: 'completed', worked_hours: x.horasTodas, worked_area: x.areaToda }))} exercicio={String(ano)} exercicioLabel={String(ano)} />}
        </Bloco>
      </div>

      {janela?.tipo === 'servicos' && <JanelaServicos {...comum} extra={janela.extra} medida={janela.medida} titulo={[janela.titulo, ...ligados.filter((f) => janela.extra[f.chave] === undefined).map((f) => f.nome)].filter((t, i, l) => l.indexOf(t) === i).join(', ')}
        cadastrados={!ligados.length && chaves(janela.extra).length === 1 && janela.extra.mes !== undefined ? data.cadastrados.find((c) => c[0] === ano && c[1] === janela.extra.mes! + 1)?.[2] : undefined}
        usar={chaves(janela.extra).some((k) => filtro[k] !== janela.extra[k]) ? () => usar(janela.extra) : undefined} />}
      {janela?.tipo === 'entregas' && <JanelaEntregas {...comum} titulo={['Entregas', ...ligados.map((f) => f.nome)].join(', ')} />}
      {janela?.tipo === 'pedidos' && <JanelaPedidos {...comum} dados={data} />}
      {janela?.tipo === 'manutencoes' && <JanelaManutencoes {...comum} lista={manut} />}
      {janela?.tipo === 'relatorio' && <Relatorio {...comum} dados={data} medida={medida} dividir={dividir} filtros={ligados} />}
    </div>
  );
}

/** Seção que só carrega quando é aberta, igual à do mapa. */
function Dobra({ titulo, legenda, children }: { titulo: string; legenda: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <div className="rounded-lg border">
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-muted/40">
        <ChevronRight className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', aberto && 'rotate-90')} /><HandCoins className="h-4 w-4 shrink-0 text-primary" />
        <span className="flex-1 text-sm font-semibold">{titulo}</span><span className="hidden text-right text-xs text-foreground/70 sm:inline">{aberto ? 'recolher' : legenda}</span>
      </button>
      {aberto && <div className="p-3 pt-0"><Suspense fallback={<Skeleton className="h-96 w-full" />}>{children}</Suspense></div>}
    </div>
  );
}

export default function AnalyticsPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><AnalisesAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Analises usarAntiga={() => trocar(true)} /></AppLayout>;
}
