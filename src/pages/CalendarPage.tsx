import { Suspense, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ComponentType } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/calendario/calendario.css';
import { Etiqueta, JanelaAtendimento, JanelaMarcar, porExtenso } from '@/components/calendario/Janelas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Casas, Contorno, NumeroVivo, semMovimento } from '@/components/vivo';
import { useCalendario } from '@/hooks/useCalendario';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { NOMES, TIPOS, chaveDoDia, diasDoMes, fraseDoDia, intensidade, mesValido, nomeDoDia, outroMes, porDia, quemFaz, type Dia, type Tipo } from '@/lib/calendario';
import { MESES } from '@/lib/painel';
import { telaSobDemanda } from '@/lib/telas';
import { cn } from '@/lib/utils';

const CalendarioAntigo = telaSobDemanda(() => import('@/pages/CalendarioAntigo') as any) as unknown as ComponentType<{ usarNovo: () => void }>;
const VISUAL = 'siscampo:calendario', SEMANA = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'], POUCOS = 8;
type Aberta = { tipo: Tipo; servico: any } | { marcar: string };

/** O que aconteceu em um dia, por assunto. */
function DoDia({ dia, dados, abrir, marcar }: { dia: string; dados?: Dia; abrir: (tipo: Tipo, s: any, de: HTMLElement) => void; marcar: (de: HTMLElement) => void }) {
  const [inteiros, setInteiros] = useState<Tipo[]>([]), hoje = chaveDoDia(new Date());
  return (
    <div className="vivo-entra">
      {(['execucao', 'marcado', 'feito', 'novo'] as Tipo[]).map((t) => {
        const l = dados?.[t] ?? [], vistos = inteiros.includes(t) || l.length <= POUCOS + 2 ? l : l.slice(0, POUCOS);
        return l.length > 0 && (
          <section key={t} data-tipo={t} className="mb-4">
            <h3 className="flex items-center gap-2 font-semibold"><span className="cal-ponto" aria-hidden />{NOMES[t].grupo}<span className="ml-auto text-sm font-normal text-foreground/75">{l.length}</span></h3>
            <ul className="mt-1.5 overflow-hidden rounded-xl border-[1.5px]">{vistos.map((s) => (
              <li key={s.id} className="[&+li]:border-t-[1.5px]">
                <button type="button" onClick={(e) => abrir(t, s, e.currentTarget)} className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-[hsl(var(--c)/.08)]">
                  <span className="min-w-0 flex-1"><span className="block break-words font-semibold leading-snug">{s.producers?.name ?? 'Produtor'}</span>
                    <span className="block text-sm text-foreground/75">{[s.demand_types?.name, s.settlements?.name, t !== 'novo' && quemFaz(s)].filter(Boolean).join(', ')}</span></span>
                  {t === 'marcado' && dia < hoje && <Etiqueta tipo={t} passou />}
                  <ChevronRight aria-hidden className="vivo-gesto gesto-anda h-5 w-5 shrink-0 text-foreground/50" />
                </button>
              </li>))}</ul>
            {vistos.length < l.length && <button type="button" onClick={() => setInteiros((x) => [...x, t])} className="vivo-tecla mt-2 min-h-11 w-full rounded-xl border-[1.5px] font-semibold">Ver todos os {l.length}</button>}
          </section>
        );
      })}
      {dia >= hoje && <Button variant="outline" className="vivo-tecla h-12 w-full text-base" onClick={(e) => marcar(e.currentTarget)}><CalendarPlus className="mr-2 h-5 w-5" aria-hidden />Marcar um atendimento neste dia</Button>}
      {dia < hoje && !dados && <p className="py-4 text-center text-foreground/75">Nenhum atendimento neste dia.</p>}
    </div>
  );
}

function Calendario({ usarAntigo }: { usarAntigo: () => void }) {
  const agora = new Date(), hoje = chaveDoDia(agora);
  // Mês, dia e assunto ficam no endereço: voltar da ficha traz a tela como estava.
  const [url, setUrl] = useSearchParams();
  const mes = mesValido(url.get('mes'), agora), { vazias, dias } = useMemo(() => diasDoMes(mes), [mes]);
  const dia = dias.find((d) => d === url.get('dia')) ?? (hoje.startsWith(mes) ? hoje : dias[0]);
  const mostrar = TIPOS.find((t) => t === url.get('mostrar')) ?? 'feito';
  const { data, isError, refetch } = useCalendario(mes);
  usePainelAoVivo();
  const mudar = (novo: Record<string, string | null>) => setUrl((u) => { const q = new URLSearchParams(u); Object.entries(novo).forEach(([k, v]) => (v === null ? q.delete(k) : q.set(k, v))); return q; }, { replace: true });
  const [sentido, setSentido] = useState(0);
  const irPara = (m: string, d: string | null = null) => { setSentido(m > mes ? 1 : m < mes ? -1 : 0); mudar({ mes: hoje.startsWith(m) ? null : m, dia: d }); };

  const pronto = data?.mes === mes, noDia = useMemo(() => (data && pronto ? porDia(data, new Date()) : new Map<string, Dia>()), [data, pronto]);
  const maior = Math.max(1, ...dias.map((d) => noDia.get(d)?.[mostrar].length ?? 0));

  const grade = useRef<HTMLDivElement>(null), moldura = useRef<HTMLSpanElement>(null), painel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const por = () => {
      const b = grade.current?.querySelector<HTMLElement>(`[data-dia="${dia}"]`), m = moldura.current;
      if (!b || !m) return;
      // Hoje já tem a luz: a moldura escura só aparece nos outros dias.
      Object.assign(m.style, { width: `${b.offsetWidth + 8}px`, height: `${b.offsetHeight + 8}px`, transform: `translate(${b.offsetLeft - 4}px, ${b.offsetTop - 4}px)`, opacity: dia === hoje ? '0' : '1' });
    };
    por();
    if (!grade.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(por); ro.observe(grade.current);
    return () => ro.disconnect();
  }, [dia, mes, hoje, pronto]);
  const escolher = (d: string) => {
    mudar({ dia: d });
    // No celular a lista fica abaixo da grade: leva até ela.
    setTimeout(() => { const p = painel.current?.getBoundingClientRect(); if (p && innerWidth < 1100 && p.top > innerHeight * 0.55) painel.current!.scrollIntoView({ block: 'start', behavior: semMovimento() ? 'auto' : 'smooth' }); }, 60);
  };

  const de = useRef<HTMLElement | null>(null), [janela, setJanela] = useState<{ que: Aberta; n: number } | null>(null), [aberta, setAberta] = useState(false);
  const abrir = (que: Aberta, origem: HTMLElement) => { de.current = origem; setJanela((j) => ({ que, n: (j?.n ?? 0) + 1 })); setAberta(true); };
  const comum = { aberta, fechar: () => setAberta(false), de: de.current };
  const [ano, m] = mes.split('-').map(Number), nomeMes = MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1);

  return (
    <div className="cal space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="flex-[1_0_170px] text-2xl font-bold tracking-tight sm:text-[28px]" aria-live="polite">{nomeMes} de {ano}</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mês anterior" onClick={() => irPara(outroMes(mes, -1))}><ChevronLeft className="h-5 w-5" /></Button>
          <Button variant="outline" className="vivo-tecla h-12 bg-card px-4 text-base" onClick={() => irPara(hoje.slice(0, 7))}>Hoje</Button>
          <Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Próximo mês" onClick={() => irPara(outroMes(mes, 1))}><ChevronRight className="h-5 w-5" /></Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntigo}>Usar o Calendário antigo</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {isError && (
        <div role="alert" className="rounded-xl border bg-card p-6 text-center">
          <p className="font-semibold">{pronto ? 'Sem conexão: estes são os últimos dados carregados.' : 'Não foi possível carregar o Calendário.'}</p>
          <Button variant="outline" className="mt-3" onClick={() => refetch()}>Tentar de novo</Button>
        </div>
      )}

      <Casas>
        {TIPOS.map((t) => (
          <button key={t} type="button" data-tipo={t} aria-pressed={mostrar === t} onClick={() => mudar({ mostrar: t === 'feito' ? null : t })} className="vivo-casa an-aperta min-h-[72px] px-4 py-2.5 text-left transition-colors">
            <b className="block text-[24px] leading-tight tracking-tight">{pronto ? <NumeroVivo texto={String(data![t].length)} /> : '–'}</b>
            <span className="flex items-center gap-2 text-[15px]"><span className="cal-ponto" aria-hidden />{NOMES[t].grupo}</span>
          </button>
        ))}
      </Casas>

      <div className="grid items-start gap-5 min-[1100px]:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <section className="overflow-hidden rounded-2xl border-[1.5px] bg-card" aria-label={`Dias de ${nomeMes}`}>
          <div className="vivo-faixa grid grid-cols-7 gap-[5px] border-b-[1.5px] px-2.5 py-2 text-center text-sm font-semibold sm:gap-1.5 sm:px-4" aria-hidden>{SEMANA.map((x) => <span key={x}>{x}</span>)}</div>
          <div className="overflow-hidden p-2.5 sm:p-4">
            <div ref={grade} key={mes} className="cal-grade cal-mes" data-tipo={mostrar} style={{ '--de': `${sentido * 48}px` } as CSSProperties}>
              {vazias > 0 && <span aria-hidden style={{ gridColumn: `span ${vazias}` }} />}
              {dias.map((d, i) => {
                const x = noDia.get(d), n = x?.[mostrar].length ?? 0;
                return (
                  <button key={d} type="button" className="cal-dia" data-dia={d} data-hoje={d === hoje || undefined} data-tom={intensidade(n, maior) || undefined} aria-pressed={d === dia} aria-current={d === hoje ? 'date' : undefined}
                    aria-label={`${porExtenso(d)}: ${pronto ? fraseDoDia(x, d) : 'carregando'}`} onClick={() => escolher(d)}>
                    {d === hoje && <Contorno sempre />}
                    <time>{i + 1}</time>
                    <b key={`${mostrar}${n}`} className="tabular-nums" style={{ '--i': i } as CSSProperties}>{n || ''}</b>
                    <span className="pontos">{TIPOS.filter((t) => t !== mostrar && x?.[t].length).map((t) => <i key={t} className="cal-ponto" data-tipo={t} />)}</span>
                  </button>
                );
              })}
              <span ref={moldura} className="cal-moldura" aria-hidden />
            </div>
            <p className="mt-3 text-sm text-foreground/75">O número é a quantidade de {NOMES[mostrar].grupo.toLowerCase()}. Os pontos coloridos mostram o que mais há no dia.</p>
          </div>
        </section>

        <div ref={painel} className={cn('scroll-mt-20 min-[1100px]:sticky min-[1100px]:top-20')} aria-live="polite">
          <Bloco icone={CalendarDays} pulso={dia} titulo={`${nomeDoDia(dia)}, ${porExtenso(dia)}`} legenda={pronto ? `${fraseDoDia(noDia.get(dia), dia)}.` : 'Carregando.'} corpo="min-[1100px]:max-h-[calc(100dvh-13rem)] min-[1100px]:overflow-y-auto">
            {pronto ? <DoDia key={dia} dia={dia} dados={noDia.get(dia)} abrir={(tipo, servico, o) => abrir({ tipo, servico }, o)} marcar={(o) => abrir({ marcar: dia }, o)} />
              : !isError && <div role="status" aria-label="Carregando o dia" className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>}
          </Bloco>
        </div>
      </div>

      {janela && ('marcar' in janela.que ? <JanelaMarcar key={janela.n} {...comum} dia={janela.que.marcar} /> : <JanelaAtendimento key={janela.n} {...comum} servico={janela.que.servico} tipo={janela.que.tipo} />)}
    </div>
  );
}

export default function CalendarPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antigo, setAntigo] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antigo'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antigo' : 'novo'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntigo(v);
  };
  if (antigo) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><CalendarioAntigo usarNovo={() => trocar(false)} /></Suspense>;
  return <AppLayout><Calendario usarAntigo={() => trocar(true)} /></AppLayout>;
}
