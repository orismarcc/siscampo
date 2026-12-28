// Página PÚBLICA (sem login). Só somas vindas de transparencia_resumo(): nenhum nome, CPF, telefone ou
// localização. Lugar com menos de 3 produtores atendidos no ano já chega somado em "Outros".
// Não separar serviço ou mês por assentamento: número pequeno identifica gente.
import { Suspense, useState, type ComponentType, type ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, HelpCircle, MapPin, MoreHorizontal, ShieldCheck, Tractor } from 'lucide-react';
import { Link } from 'react-router-dom';
import logo from '@/assets/logo-transparent.png';
import { BotaoAjuda } from '@/components/Ajuda';
import '@/components/analises/analises.css';
import { Colunas } from '@/components/analises/Graficos';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Destaque, DestaqueLinha, DestaqueNumero, useVisto } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useHoje } from '@/hooks/useHoje';
import { transparenciaDoAno, type TransparenciaResumo } from '@/hooks/useSupabaseData';
import { MESES } from '@/lib/painel';
import { telaSobDemanda } from '@/lib/telas';
import { anoInicial, contagem, explicaServico, meses, nf, nomeDoLugar, nomeDoServico, parte, temNumeros } from '@/lib/transparencia';
import { cn } from '@/lib/utils';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Antiga = telaSobDemanda(() => import('@/pages/TransparenciaAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:transparencia';

/** Linha que abre no lugar e mostra a explicação embaixo. */
function Abre({ rotulo, children, abre = 'Abrir ›', fecha = 'Fechar', detalhe }: { rotulo?: string; children: ReactNode; abre?: ReactNode; fecha?: ReactNode; detalhe: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return (
    <li className="border-t first:border-t-0">
      <button type="button" aria-expanded={aberto} aria-label={rotulo} onClick={() => setAberto(!aberto)} className="vivo-linha grid min-h-[52px] w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl px-2 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">{children}<span aria-hidden className="col-start-2 row-start-1 min-w-[3.4rem] text-right text-[15px] font-semibold text-primary">{aberto ? fecha : abre}</span></button>
      <div className={cn('grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none', aberto ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}><div className={cn('overflow-hidden', !aberto && 'invisible')}><div className="px-2 pb-3 text-[15px] leading-relaxed">{detalhe}</div></div></div>
    </li>
  );
}

function Barras({ itens }: { itens: { nome: string; valor: number; detalhe: string }[] }) {
  const visto = useVisto(), maior = Math.max(1, ...itens.map((x) => x.valor));
  return (
    <ul className="-m-2">{itens.map((x, i) => (
      <Abre key={x.nome} rotulo={`${x.nome}: ${contagem(x.valor, 'atendimento', 'atendimentos')}`} detalhe={x.detalhe}>
        <span className="flex items-baseline justify-between gap-3"><strong className="min-w-0 font-semibold [overflow-wrap:anywhere]">{x.nome}</strong><b className="tabular-nums">{nf(x.valor)}</b></span>
        <span aria-hidden className="col-span-2 block h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-[hsl(113_45%_38%)] transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: visto ? `${(x.valor / maior) * 100}%` : 0, transitionDelay: `${Math.min(i, 10) * 45}ms` }} /></span>
      </Abre>
    ))}</ul>
  );
}

const PERGUNTAS = [
  ['Como peço um serviço?', 'Procure a Secretaria Municipal de Agricultura. A equipe registra o seu pedido e ele entra na fila.'],
  ['O que é um atendimento?', 'É um serviço da Secretaria já terminado, como o preparo da terra, o transporte de calcário ou uma visita técnica. Pedido que ainda está na fila não conta.'],
  ['Por que existe "Outros lugares"?', 'Para ninguém ser identificado. Lugar com menos de 3 produtores atendidos no ano entra nessa soma.'],
  ['O que são horas de máquina e hectares?', 'Horas de máquina é o tempo em que as máquinas trabalharam. Hectare é o tamanho da terra trabalhada: 1 hectare tem 10.000 m², mais ou menos um campo de futebol.'],
  ['De onde vêm os números?', 'Do sistema que a Secretaria usa todo dia. Esta página se atualiza sozinha.'],
];

function Numeros({ d, antes }: { d: TransparenciaResumo; antes?: TransparenciaResumo }) {
  const [mes, setMes] = useState<number | null>(null), t = d.totais, doMes = meses(d, 'atendimentos'), horas = meses(d, 'horas'), doMesAntes = antes ? meses(antes, 'atendimentos') : null;
  const noAnterior = (v?: number) => (antes ? ` Em ${antes.ano}, ${v ? (v === 1 ? 'foi 1' : `foram ${nf(v)}`) : 'não houve nenhum'}.` : '');
  return (
    <div className="space-y-4">
      <Destaque valor={`${d.ano}-${t.atendimentos}`} className="!pb-3">
        <div className="grid gap-x-10 gap-y-2 md:grid-cols-2 md:items-center">
          <DestaqueNumero texto={nf(t.atendimentos)} legenda={t.atendimentos === 1 ? 'atendimento realizado' : 'atendimentos realizados'} className="text-[60px] leading-none sm:text-[72px]" />
          <dl><DestaqueLinha nome="Produtores atendidos">{nf(t.produtores_atendidos)}</DestaqueLinha><DestaqueLinha nome="Horas de máquina">{nf(t.horas_maquina)}</DestaqueLinha><DestaqueLinha nome="Hectares trabalhados">{nf(t.hectares)}</DestaqueLinha><DestaqueLinha nome="Pedidos na fila hoje">{nf(d.em_aberto_hoje)}</DestaqueLinha></dl>
        </div>
      </Destaque>

      <Bloco icone={CalendarDays} titulo="Mês a mês" legenda="Toque em um mês para ver os números." pulso={String(d.ano)}>
        <Colunas valores={doMes} antes={doMesAntes} ano={d.ano} alt={170} tocar={(m) => setMes(mes === m ? null : m)} />
        <div role="status">{mes !== null && <p className="mt-3 rounded-xl bg-primary/10 px-4 py-3 text-base">Em <strong>{MESES[mes]} de {d.ano}</strong>: <strong>{contagem(doMes[mes], 'atendimento', 'atendimentos')}</strong> e {nf(horas[mes])} horas de máquina.{noAnterior(doMesAntes?.[mes])}</p>}</div>
      </Bloco>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Bloco icone={Tractor} titulo="O que foi feito" pulso={String(d.ano)}>
          <Barras itens={d.por_tipo.map((x) => ({ nome: nomeDoServico(x.tipo), valor: x.atendimentos, detalhe: `${explicaServico(x.tipo)} É ${parte(x.atendimentos, t.atendimentos)} do total do ano.${noAnterior(antes?.por_tipo.find((y) => y.tipo === x.tipo)?.atendimentos)}`.trim() }))} />
        </Bloco>
        <Bloco icone={MapPin} titulo="Onde foi feito" pulso={String(d.ano)}>
          <Barras itens={d.por_assentamento.map((x) => ({ nome: nomeDoLugar(x.assentamento), valor: x.atendimentos, detalhe: `${contagem(x.produtores, 'produtor atendido', 'produtores atendidos')} e ${nf(x.horas)} horas de máquina. É ${parte(x.atendimentos, t.atendimentos)} do total do ano.` }))} />
        </Bloco>
      </div>
    </div>
  );
}

function Portal({ usarAntiga }: { usarAntiga: () => void }) {
  const { isAuthenticated } = useAuth(), anoHoje = +useHoje().slice(0, 4), anos = [anoHoje, anoHoje - 1, anoHoje - 2];
  const consultas = useQueries({ queries: anos.map(transparenciaDoAno) }), [escolhido, setEscolhido] = useState<number | null>(null);
  const ano = escolhido ?? anoInicial(anos, consultas), i = anos.indexOf(ano ?? -1), atual = consultas[i], semSinal = consultas.some((c) => c.isPending && c.fetchStatus === 'paused');
  const comNumeros = anos.filter((a, k) => temNumeros(consultas[k].data) || a === ano), anterior = consultas[i + 1]?.data;
  return (
    <div className="an min-h-screen bg-background">
      <header className="border-b-[1.5px] bg-card">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
          <img src={logo} alt="Secretaria de Agricultura de Confresa" className="h-12 w-auto sm:h-14" />
          <p className="min-w-0 flex-1 text-[15px] leading-tight text-foreground/75"><span className="hidden sm:block">Prefeitura de Confresa/MT</span></p>
          <BotaoAjuda className="border-primary/30 text-primary hover:bg-muted" />
          <Link to="/login" className="inline-flex min-h-11 items-center rounded-full border border-primary/30 px-3 text-sm font-semibold text-primary outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">Equipe</Link>
          {isAuthenticated && <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="h-11 w-11" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
        </div>
      </header>
      <main className="mx-auto max-w-[1080px] space-y-4 px-3 py-5 sm:px-4 sm:py-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-[1_1_260px]"><p className="font-semibold text-primary">Portal da Transparência</p>
          <h1 className="text-balance text-[26px] font-bold leading-tight tracking-tight sm:text-[30px]">O que a Agricultura fez{ano ? ` em ${ano}` : ''}</h1></div>
          {comNumeros.length > 1 && <div role="group" aria-label="Ano" className="flex overflow-hidden rounded-xl border-[1.5px] bg-card">{comNumeros.map((a) => <button key={a} type="button" aria-pressed={a === ano} onClick={() => setEscolhido(a)} className={cn('min-h-12 border-l px-4 font-semibold transition-colors first:border-l-0', a === ano ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10')}>{a}</button>)}</div>}
        </div>
        {atual?.data ? (temNumeros(atual.data) ? <Numeros key={ano} d={atual.data} antes={temNumeros(anterior) ? anterior : undefined} /> : <p className="rounded-2xl border-[1.5px] bg-card p-5">Ainda não há atendimentos terminados neste ano.</p>)
          : atual?.isError || semSinal ? <div role="alert" className="rounded-2xl border-[1.5px] bg-card p-5"><p className="font-semibold">{semSinal ? 'Você está sem internet. Os números aparecem quando o sinal voltar.' : 'Não foi possível carregar os números agora.'}</p>{!semSinal && <Button variant="outline" className="vivo-tecla mt-3 h-12 bg-card text-base" onClick={() => void atual.refetch()}>Tentar de novo</Button>}</div>
            : <div role="status" className="space-y-4"><span className="sr-only">Carregando os números…</span><Skeleton className="h-52 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div>}
        <Bloco icone={HelpCircle} titulo="Perguntas">
          <ul className="-m-2">{PERGUNTAS.map(([p, resposta]) => <Abre key={p} detalhe={resposta} abre={<ChevronDown className="ml-auto h-5 w-5" />} fecha={<ChevronDown className="ml-auto h-5 w-5 rotate-180" />}><strong className="font-semibold">{p}</strong></Abre>)}</ul>
        </Bloco>
        <p className="flex gap-2.5 rounded-xl bg-primary/10 px-4 py-3 text-[15px]"><ShieldCheck aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span>Só mostramos somas. Nenhum nome, documento ou endereço de produtor aparece aqui (Leis 12.527/2011 e 13.709/2018).</span></p>
      </main>
    </div>
  );
}

export default function TransparenciaPage() {
  // A antiga fica guardada só para a equipe comparar; a escolha vale neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => { try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ } setAntiga(v); };
  return antiga ? <Suspense fallback={null}><Antiga usarNova={() => trocar(false)} /></Suspense> : <Portal usarAntiga={() => trocar(true)} />;
}
