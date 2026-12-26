import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { CalendarRange, MoreHorizontal, Plus, Search, X } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/servicos/servicos.css';
import '@/components/entregas/entregas.css';
import { Colunas } from '@/components/analises/Graficos';
import { CadastroEntrega, type Comeco } from '@/components/entregas/CadastroEntrega';
import { CadastroLote } from '@/components/entregas/CadastroLote';
import { Linha } from '@/components/entregas/Lista';
import { Lotes } from '@/components/entregas/Lotes';
import { Alcance, AlcancePorLugar, Atencao, CincoMaiores, PorTipo, VezesQueRecebeu } from '@/components/entregas/Metricas';
import { PaginaEntrega } from '@/components/entregas/PaginaEntrega';
import { PaginaLote } from '@/components/entregas/PaginaLote';
import { Falhou, TECLA, Voltar } from '@/components/entregas/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Destaque, DestaqueLinha, DestaqueNumero, DestaqueTraco, useMoldura } from '@/components/vivo';
import { useEntrega, useListaEntregas, usePainelEntregas, type EntregaAberta } from '@/hooks/useEntregas';
import { useFotosDosServicos } from '@/hooks/useServicos';
import { useSettlements } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { dataCurta } from '@/lib/dams';
import { chegouDepois, gente, situacaoDoLote, type FiltrosEntregas, type PainelEntregas } from '@/lib/entregas';
import { MESES } from '@/lib/painel';
import type { Servico } from '@/lib/servicos';
import { telaSobDemanda } from '@/lib/telas';

const EntregasAntiga = telaSobDemanda(() => import('@/pages/EntregasAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:entregas', PARTE = 24;
const SELETOR = 'h-12 min-w-0 flex-[1_1_150px] cursor-pointer text-ellipsis rounded-xl border-[1.5px] bg-card px-3 text-base sm:max-w-[260px]';
const ABAS = [{ id: 'lotes', nome: 'Lotes' }, { id: 'lista', nome: 'Lista' }, { id: 'metricas', nome: 'Métricas' }] as const;
type Aba = (typeof ABAS)[number]['id'];
const SO: Record<string, string> = { sem_termo: 'Só entregas sem termo anexado', repetiram: 'Só quem recebeu mais de uma vez', sobras: 'Só lotes com sobra', datas: 'Só lotes com entrega antes da chegada' };
type Janela = { que: 'lote'; id: string | null } | { que: 'entrega'; e: EntregaAberta | null; comeco?: Comeco };

const Ligado = ({ children, tirar }: { children: string; tirar: () => void }) => <button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] border-primary bg-card px-3.5 text-left font-semibold text-primary" aria-label={`Tirar o filtro: ${children}`} onClick={tirar}>{children}<X aria-hidden className="h-4 w-4 shrink-0" /></button>;

/** Os doze meses do ano, com o ano anterior ao lado quando ele tem entregas. */
function PorMes({ d, ano, className, ir }: { d: PainelEntregas; ano: number; className?: string; ir: (x: Record<string, string>) => void }) {
  const doAno = (a: number) => MESES.map((_, m) => d.meses.find((x) => x.ano === a && x.mes === m + 1)?.n ?? 0), agora = doAno(ano), antes = doAno(ano - 1), total = agora.reduce((s, x) => s + x, 0);
  return <Bloco icone={CalendarRange} titulo="Entregas por mês" legenda={`${gente(total, 'entrega feita', 'entregas feitas')} em ${ano}`} className={className} pulso={String(ano)}><div className="an -mt-4"><Colunas valores={agora} antes={antes.some(Boolean) ? antes : null} ano={ano} alt={110} tocar={(m) => { if (agora[m]) ir({ aba: 'lista', situacao: 'entregue', ano: String(ano), mes: String(m + 1) }); }} /></div></Bloco>;
}

function Entregas({ usarAntiga }: { usarAntiga: () => void }) {
  const [url, setUrl] = useSearchParams(), lugar = useLocation(), nav = useNavigate(), como = useNavigationType(), estado = (lugar.state ?? {}) as { daqui?: boolean };
  // O endereço antigo (?aba=realizadas) continua valendo: vem das Análises.
  const velho = url.get('aba') === 'realizadas', aba: Aba = velho ? 'lista' : ABAS.find((a) => a.id === url.get('aba'))?.id ?? 'lotes';
  const lote = url.get('lote'), id = url.get('detail'), so = url.get('so') ?? '', p = (k: string) => url.get(k) ?? '', situacao = velho ? 'entregue' : p('situacao');
  // A busca fica na memória da página, nunca no endereço: pode ser um CPF.
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState(''), [limite, setLimite] = useState(PARTE), [janela, setJanela] = useState<Janela | null>(null);
  useEffect(() => { if (texto.trim() === busca) return; const t = setTimeout(() => { setBusca(texto.trim()); setLimite(PARTE); }, texto.trim() ? 250 : 0); return () => clearTimeout(t); }, [texto, busca]);

  const anoDaMetrica = aba === 'metricas' && Number(p('ano')) ? Number(p('ano')) : null, painel = usePainelEntregas(anoDaMetrica), d = painel.data;
  const filtros: FiltrosEntregas = { busca, situacao, lote: p('do'), assentamento: p('assentamento'), ano: p('ano'), mes: p('ano') ? p('mes') : '', so: so === 'sem_termo' || so === 'repetiram' ? so : '', ordem: p('ordem') };
  const naLista = aba === 'lista' && !lote && !id, lista = useListaEntregas(filtros, limite, naLista), uma = useEntrega(id), { data: lugares = [] } = useSettlements();
  const caminhos = [...new Set([...(d?.lotes ?? []).map((l) => l.foto), ...(lista.data?.itens ?? []).map((e) => e.foto), uma.data?.entrega.demand_types?.foto_path].filter(Boolean))] as string[];
  const { data: fotos } = useFotosDosServicos(caminhos.map((foto) => ({ foto }) as Servico));

  // Abrir um lote ou uma entrega vira um passo no histórico: o botão Voltar do celular funciona.
  const abrir = (x: Record<string, string>) => { setLimite(PARTE); nav(`/deliveries?${new URLSearchParams(x)}`, { state: { daqui: true } }); if (x.aba === 'lista') { setTexto(''); setBusca(''); } };
  const mudar = (x: Record<string, string | null>) => { setLimite(PARTE); setUrl((u) => { const q = new URLSearchParams(u); if (velho) { q.set('aba', 'lista'); q.set('situacao', 'entregue'); } Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); return q; }, { replace: true, state: lugar.state }); };
  const voltar = () => { if (estado.daqui) nav(-1); else nav('/deliveries', { replace: true }); };
  // Cada página começa do alto; ao voltar, a lista reaparece onde estava.
  const onde = `${id ?? ''}/${lote ?? ''}/${aba}`, alturas = useRef<Record<string, number>>({}), atual = useRef(onde);
  useLayoutEffect(() => { const guarda = () => { alturas.current[atual.current] = window.scrollY; }; window.addEventListener('scroll', guarda, { passive: true }); return () => window.removeEventListener('scroll', guarda); }, []);
  useLayoutEffect(() => { if (atual.current === onde) return; const y = como === 'POP' ? alturas.current[onde] ?? 0 : 0; atual.current = onde; window.scrollTo?.(0, y); }, [onde, como]);
  const { caixa, moldura } = useMoldura<HTMLDivElement>('[aria-pressed="true"]', aba);

  const doLote = d?.lotes.find((l) => l.id === lote), anos = [...new Set((d?.meses ?? []).map((m) => m.ano))].sort((a, b) => b - a), anoAgora = new Date().getFullYear(), anoDoGrafico = anoDaMetrica ?? (anos.includes(anoAgora) ? anoAgora : anos[0]);
  const entreguesNoAno = (d?.meses ?? []).filter((m) => m.ano === anoAgora).reduce((s, m) => s + m.n, 0), lotesVistos = (d?.lotes ?? []).filter((l) => (so === 'sobras' ? situacaoDoLote(l) === 'sobra' : so === 'datas' ? chegouDepois(l) : true));
  const falhou = painel.isError && <Falhou texto={d ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar as entregas. Nada foi apagado.'} tentar={() => void painel.refetch()} />;
  const irEntrega = (x: string) => abrir({ detail: x }), irLote = (x: string) => abrir({ lote: x }), carregando = <div role="status" aria-label="Carregando as entregas" className="ent-lotes">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-80 rounded-2xl" />)}</div>;

  const pagina = id ? (
    <><Voltar onClick={voltar}>Voltar</Voltar>
      {uma.isError && !uma.data ? <Falhou texto="Não foi possível carregar esta entrega." tentar={() => void uma.refetch()} /> : uma.isLoading ? <Skeleton className="h-96 rounded-2xl" /> : !uma.data ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Esta entrega não existe mais.</p>
        : <PaginaEntrega key={id} e={uma.data.entrega} termos={uma.data.termos} fotos={fotos} abrir={irEntrega} editar={() => setJanela({ que: 'entrega', e: uma.data!.entrega })} sair={voltar} />}</>
  ) : lote ? (
    <><Voltar onClick={voltar}>Voltar</Voltar>{falhou}
      {doLote ? <PaginaLote key={lote} l={doLote} fotos={fotos} ir={abrir} abrir={irEntrega} editar={() => setJanela({ que: 'lote', id: lote })} entregar={() => setJanela({ que: 'entrega', e: null, comeco: { tipo: doLote.tipo_id, lote } })} sair={voltar} /> : d ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Este lote não existe mais.</p> : !painel.isError && <Skeleton className="h-96 rounded-2xl" />}</>
  ) : (
    <>
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Entregas</h1>
        <Button variant="outline" className="vivo-tecla hidden h-12 bg-card px-4 text-base sm:inline-flex" onClick={() => setJanela({ que: 'lote', id: null })}>Novo lote</Button>
        <Button className="vivo-tecla h-12 px-4 text-base" onClick={() => setJanela({ que: 'entrega', e: null })}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Nova entrega</Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px] sm:hidden" onSelect={() => setJanela({ que: 'lote', id: null })}>Novo lote</DropdownMenuItem><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar Entregas antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      <div ref={caixa} className="ent-abas" role="group" aria-label="O que ver"><span ref={moldura} aria-hidden className="vivo-moldura" />{ABAS.map((a) => <button key={a.id} type="button" aria-pressed={aba === a.id} onClick={() => { setTexto(''); setBusca(''); setLimite(PARTE); nav(a.id === 'lotes' ? '/deliveries' : `/deliveries?aba=${a.id}`, { replace: true }); }}>{a.nome}</button>)}</div>
      {falhou}

      {aba === 'lotes' && (!d ? !painel.isError && carregando : (
        <>
          <div className="grid gap-4 min-[900px]:grid-cols-[340px_minmax(0,1fr)]">
            <Destaque valor={d.faltam} className="self-start">
              <h2 className="text-lg font-bold">Falta entregar</h2><DestaqueNumero texto={inteiro(d.faltam)} legenda={d.faltam === 1 ? 'entrega' : 'entregas'} /><DestaqueTraco />
              <dl>{d.mais_antiga && <DestaqueLinha nome="Mais antiga marcada para">{dataCurta(d.mais_antiga, !d.mais_antiga.startsWith(String(anoAgora)))}</DestaqueLinha>}<DestaqueLinha nome={`Entregues em ${anoAgora}`}>{inteiro(entreguesNoAno)}</DestaqueLinha></dl>
              {d.faltam > 0 && <button type="button" className="ent-link border-t" onClick={() => abrir({ aba: 'lista', situacao: 'falta' })}>Ver quem falta receber ›</button>}
            </Destaque>
            {anoDoGrafico && <PorMes d={d} ano={anoDoGrafico} ir={abrir} />}
          </div>
          {(so === 'sobras' || so === 'datas') && <Ligado tirar={() => mudar({ so: null })}>{SO[so]}</Ligado>}
          {lotesVistos.length ? <Lotes lotes={lotesVistos} fotos={fotos} abrir={irLote} /> : <div className="grid justify-items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-8 text-center"><p>{so ? 'Nenhum lote assim agora.' : 'Nenhum lote cadastrado ainda.'}</p>{!so && <Button className="vivo-tecla h-12 text-base" onClick={() => setJanela({ que: 'lote', id: null })}>Cadastrar o primeiro lote</Button>}</div>}
          {d.sem_lote > 0 && !so && <button type="button" className={TECLA} onClick={() => abrir({ aba: 'lista', do: 'nenhum' })}>Ver {gente(d.sem_lote, 'entrega sem lote', 'entregas sem lote')}</button>}
        </>))}

      {aba === 'lista' && (
        <>
          <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input type="search" autoComplete="off" value={texto} onChange={(x) => setTexto(x.target.value)} placeholder="Nome, CPF ou telefone" aria-label="Buscar entregas" className="h-14 rounded-xl border-[1.5px] bg-card pl-12 text-lg" /></div>
          <div className="flex flex-wrap gap-2.5">
            <select aria-label="Situação" className={SELETOR} value={situacao} onChange={(x) => mudar({ situacao: x.target.value })}><option value="">Todas as situações</option><option value="falta">Falta entregar</option><option value="entregue">Entregue</option></select>
            <select aria-label="Lote" className={SELETOR} value={p('do')} onChange={(x) => mudar({ do: x.target.value })}><option value="">Todos os lotes</option>{d?.lotes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}{!!d?.sem_lote && <option value="nenhum">Sem lote</option>}</select>
            <select aria-label="Assentamento" className={SELETOR} value={p('assentamento')} onChange={(x) => mudar({ assentamento: x.target.value })}><option value="">Todos os assentamentos</option>{(lugares as any[]).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <select aria-label="Ano da entrega" className={SELETOR} value={p('ano')} onChange={(x) => mudar({ ano: x.target.value, mes: null })}><option value="">Qualquer ano</option>{[...new Set([...anos, ...(Number(p('ano')) ? [Number(p('ano'))] : [])])].map((a) => <option key={a}>{a}</option>)}</select>
            {p('ano') && <select aria-label="Mês da entrega" className={SELETOR} value={p('mes')} onChange={(x) => mudar({ mes: x.target.value })}><option value="">O ano todo</option>{MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>}
            <select aria-label="Ordem" className={SELETOR} value={p('ordem')} onChange={(x) => mudar({ ordem: x.target.value })}><option value="">Mais recentes primeiro</option><option value="maiores">Maior quantidade primeiro</option><option value="nome">Por nome</option><option value="lugar">Por assentamento</option></select>
          </div>
          {(so === 'sem_termo' || so === 'repetiram') && <Ligado tirar={() => mudar({ so: null })}>{SO[so]}</Ligado>}
          {lista.isError && <Falhou texto="Não foi possível carregar a lista." tentar={() => void lista.refetch()} />}
          {!lista.data ? !lista.isError && <div role="status" aria-label="Carregando a lista" className="space-y-2">{[1, 2, 3, 4, 5].map((n) => <Skeleton key={n} className="h-20 rounded-xl" />)}</div>
            : !lista.data.itens.length ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Nenhuma entrega encontrada{busca && ` com "${busca}"`}.</p>
            : <section aria-busy={lista.isPlaceholderData} className={`transition-opacity duration-200 ${lista.isPlaceholderData ? 'opacity-60' : ''}`}>
                <h2 className="mb-2.5 text-[19px] font-bold tracking-tight" aria-live="polite">{gente(lista.data.total, 'entrega', 'entregas')} para {gente(lista.data.pessoas)}{lista.data.faltam > 0 && lista.data.faltam < lista.data.total && `, ${lista.data.faltam === 1 ? 'falta' : 'faltam'} ${inteiro(lista.data.faltam)}`}</h2>
                <ul className="ent-lista">{lista.data.itens.map((e, i) => <li key={e.id} className="vivo-entra" style={{ '--i': i % PARTE } as React.CSSProperties}><Linha e={e} fotos={fotos} comFoto abrir={irEntrega} /></li>)}</ul>
                {lista.data.itens.length < lista.data.total && <button type="button" className={`${TECLA} mt-4 w-full sm:w-auto`} disabled={lista.isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {inteiro(lista.data.total - lista.data.itens.length)})</button>}
              </section>}
        </>)}

      {aba === 'metricas' && (!d ? !painel.isError && carregando : (
        <>
          {anos.length > 0 && <select aria-label="Ano das métricas" className={SELETOR} value={anoDaMetrica ?? ''} onChange={(x) => mudar({ ano: x.target.value })}><option value="">Todos os anos</option>{anos.map((a) => <option key={a}>{a}</option>)}</select>}
          <div className={`ent-g transition-opacity ${painel.isPlaceholderData ? 'opacity-60' : ''}`}>
            <Alcance d={d} ano={anoDaMetrica} ir={abrir} />
            <VezesQueRecebeu d={d} ano={anoDaMetrica} ir={abrir} />
            <Atencao d={d} ir={abrir} />
            <AlcancePorLugar d={d} ano={anoDaMetrica} ir={abrir} />
            <CincoMaiores d={d} abrir={irLote} />
            {anoDoGrafico && <PorMes d={d} ano={anoDoGrafico} ir={abrir} className="larga" />}
            <PorTipo d={d} ano={anoDaMetrica} />
          </div>
        </>))}
    </>
  );

  return (
    <div className="ent srv space-y-4">
      {pagina}
      {janela?.que === 'lote' && (!janela.id || d?.lotes.some((l) => l.id === janela.id)) && <CadastroLote l={d?.lotes.find((l) => l.id === janela.id) ?? null} fechar={() => setJanela(null)} criado={irLote} />}
      {janela?.que === 'entrega' && <CadastroEntrega e={janela.e} comeco={janela.comeco} fechar={() => setJanela(null)} criada={irEntrega} />}
    </div>
  );
}

export default function DeliveriesPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><EntregasAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Entregas usarAntiga={() => trocar(true)} /></AppLayout>;
}
