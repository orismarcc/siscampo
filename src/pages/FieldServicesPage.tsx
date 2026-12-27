import { Suspense, useRef, useState, type ComponentType, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { MoreHorizontal, Search } from 'lucide-react';
import '@/components/analises/analises.css';
import '@/components/servicos/servicos.css';
import '@/components/filas/filas.css';
import { Falhou } from '@/components/entregas/Pecas';
import { Distribuir, type Pedido } from '@/components/filas/Distribuir';
import { Foto, JanelaLista, JanelaPronto, Selo, Ver } from '@/components/filas/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastAction } from '@/components/ui/toast';
import { Contorno, NumeroVivo, semMovimento } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useDesfazer, useFilas, usePassar } from '@/hooks/useFilas';
import { usePainelAoVivo } from '@/hooks/usePainel';
import { useFotosDosServicos } from '@/hooks/useServicos';
import { inteiro } from '@/lib/analises';
import { friendlyDbError } from '@/lib/dbErrors';
import { dataCurta } from '@/lib/dams';
import { SEM, daFila, iniciais, prontos, semQuem, type Antes, type Filas, type Operador } from '@/lib/filas';
import type { Servico } from '@/lib/servicos';
import { telaSobDemanda } from '@/lib/telas';
import { textIncludes } from '@/lib/text';

const FilasAntiga = telaSobDemanda(() => import('@/pages/FilasAntiga') as unknown as Promise<{ default: ComponentType }>) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:filas', POUCOS = 5;
type JanelaAberta = { que: 'item'; id: string; de: HTMLElement | null } | { que: 'lista'; de: HTMLElement | null } | { que: 'passar'; pedido: Pedido };

/** Os prontos sem ninguém para atender. Verde quando não falta nenhum. */
function Aviso({ d, passa, ir, escolher }: { d: Filas; passa: boolean; ir: (q: string) => void; escolher: (de: HTMLElement) => void }) {
  const falta = semQuem(d), sem = falta.filter((i) => !i.operador).length, total = d.itens.length, primeiro = d.operadores.find((o) => !o.ativo && daFila(d, o.id).length);
  if (!total) return null;
  return (
    <section className="fil-aviso" data-ok={!falta.length}><Contorno key={falta.length} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-2.5">
        <div className="min-w-0 flex-[1_1_240px]">
          <h2 className="text-lg font-bold">{falta.length ? 'Prontos, mas sem quem atenda' : 'Todos os prontos têm quem atenda'}</h2>
          <p data-numero className="flex flex-wrap items-baseline gap-x-2.5"><NumeroVivo texto={inteiro(falta.length || total)} className="fil-n text-[42px] font-extrabold tracking-tight" /><span className="text-[15px]">{falta.length ? `de ${inteiro(total)} ${total === 1 ? 'atendimento pronto' : 'atendimentos prontos'}` : total === 1 ? 'atendimento pronto' : 'atendimentos prontos'}</span></p>
        </div>
        {passa && falta.length > 0 && <Button className="vivo-tecla h-12 w-full text-base sm:w-auto" onClick={(e) => escolher(e.currentTarget)}>Escolher operador</Button>}
      </div>
      {falta.length > sem && <button type="button" className="fil-al" onClick={() => primeiro && ir(primeiro.id)}><span className="flex-1">Com operador desativado</span><b className="tabular-nums">{inteiro(falta.length - sem)}</b><Ver>Ver</Ver></button>}
      {sem > 0 && <button type="button" className="fil-al" onClick={() => ir(SEM)}><span className="flex-1">Sem operador nenhum</span><b className="tabular-nums">{inteiro(sem)}</b><Ver>Ver</Ver></button>}
    </section>
  );
}

function Pessoas({ d, quem, ir }: { d: Filas; quem: string; ir: (q: string) => void }) {
  const [busca, setBusca] = useState(''), [mais, setMais] = useState(false), n = (o: Operador) => daFila(d, o.id).length, maior = (a: Operador, b: Operador) => n(b) - n(a) || a.nome.localeCompare(b.nome, 'pt-BR');
  const casa = (o: Operador) => textIncludes(o.nome, busca.trim()), ativos = d.operadores.filter((o) => o.ativo).sort(maior), parados = d.operadores.filter((o) => !o.ativo && n(o)).sort(maior), semFila = d.operadores.filter((o) => !o.ativo && !n(o) && o.feitos > 0).sort((a, b) => b.feitos - a.feitos);
  const sem = daFila(d, SEM).length, vistos = [ativos, parados, semFila].map((l) => l.filter(casa)), abre = mais || !!busca.trim() || semFila.some((o) => o.id === quem);
  const linha = (id: string, nome: string, ini: string, tom: string, texto: string) => <button key={id} type="button" className="fil-r" aria-current={quem === id} onClick={() => ir(id)}><span className="fil-av" data-tom={tom} aria-hidden>{ini}</span><span className="q"><strong>{nome}</strong><span>{texto}</span></span>{quem === id ? <span className="fil-ver">Aberta</span> : <Ver>Ver</Ver>}</button>;
  const grupo = (titulo: string, l: Operador[], tom: string, texto: (o: Operador) => string) => l.length > 0 && <div><div className="fil-cab"><h3>{titulo}</h3><span className="tabular-nums">{inteiro(l.reduce((s, o) => s + n(o), 0))}</span></div>{l.map((o) => linha(o.id, o.nome, iniciais(o.nome), tom, texto(o)))}</div>;
  const servicos = (o: Operador) => o.tipos.map((t) => t.nome).join(', ');
  return (
    <div className="space-y-3">
      {d.operadores.length > 8 && <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input type="search" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar operador" aria-label="Buscar operador" className="h-12 rounded-xl border-[1.5px] bg-card pl-11 text-base" /></div>}
      <section className="fil-c" aria-label="Operadores">
        {sem > 0 && !busca.trim() && <div><div className="fil-cab"><h3>Falta escolher</h3><span className="tabular-nums">{inteiro(sem)}</span></div>{linha(SEM, 'Sem operador', '?', 'falta', prontos(sem))}</div>}
        {grupo('Ativos', vistos[0], '', (o) => [servicos(o), prontos(n(o))].filter(Boolean).join(', '))}
        {grupo('Desativados', vistos[1], 'cinza', (o) => [servicos(o), prontos(n(o))].filter(Boolean).join(', '))}
        {vistos[2].length > 0 && (abre ? <div><div className="fil-cab"><h3>Desativados sem fila</h3></div>{vistos[2].map((o) => linha(o.id, o.nome, iniciais(o.nome), 'cinza', `${inteiro(o.feitos)} ${o.feitos === 1 ? 'feito' : 'feitos'} em ${d.ano}`))}</div> : <button type="button" className="fil-mais" onClick={() => setMais(true)}>Ver mais {vistos[2].length} {vistos[2].length === 1 ? 'desativado' : 'desativados'} sem fila</button>)}
        {!!busca.trim() && !vistos.flat().length && <p className="p-6 text-center">Nenhum operador com "{busca.trim()}".</p>}
      </section>
    </div>
  );
}

function FilaAberta({ d, quem, fotos, passa, abrir, lista, passar }: { d: Filas; quem: string; fotos?: Record<string, string>; passa: boolean; abrir: (id: string, de: HTMLElement) => void; lista: (de: HTMLElement) => void; passar: (de: HTMLElement) => void }) {
  const [tudo, setTudo] = useState(false), o = d.operadores.find((x) => x.id === quem), l = daFila(d, quem), v = tudo ? l : l.slice(0, POUCOS), lugares = new Set(l.map((i) => i.lugar_id)).size;
  const capa = l[0] ?? (o?.tipos[0] && { tipo: o.tipos[0].nome, grupo: o.tipos[0].grupo, maquina: o.tipos[0].maquina, foto: o.tipos[0].foto }), semDono = quem === SEM || !o?.ativo;
  return (
    <section className="fil-c" aria-label="Fila">
      {capa && <Foto i={capa} fotos={fotos} className="fil-foto" />}
      <div className="flex flex-wrap items-center gap-3 p-4">
        <span className="fil-av" data-tom={quem === SEM ? 'falta' : semDono ? 'cinza' : ''} aria-hidden>{o ? iniciais(o.nome) : '?'}</span>
        <div className="min-w-0 flex-[1_1_190px]"><h2 className="break-words text-xl font-bold leading-tight tracking-tight">{o ? `Fila de ${o.nome}` : 'Sem operador'}</h2>
          <p className="text-[15px] text-foreground/75">{o && !o.ativo && 'Desativado. '}{l.length ? `${inteiro(l.length)} ${l.length === 1 ? 'pronto' : 'prontos'} em ${lugares} ${lugares === 1 ? 'assentamento' : 'assentamentos'}` : 'Nenhum pronto agora'}</p>
          {o && o.feitos > 0 && <p className="text-[15px] text-foreground/75">{inteiro(o.feitos)} {o.feitos === 1 ? 'feito' : 'feitos'} em {d.ano}{o.ultimo && `, o último em ${dataCurta(o.ultimo, false)}`}</p>}</div>
        {l.length > 0 && (semDono ? passa && <Button className="vivo-tecla h-12 w-full text-base sm:w-auto" onClick={(e) => passar(e.currentTarget)}>{quem === SEM ? 'Escolher operador' : 'Passar para outro'}</Button> : <Button variant="outline" className="vivo-tecla h-12 w-full bg-card text-base sm:w-auto" onClick={(e) => lista(e.currentTarget)}>Mandar a lista</Button>)}
      </div>
      {l.length ? <ol>{v.map((i, k) => (
        <li key={i.id} className="vivo-entra" style={{ '--i': k < POUCOS ? k : k - POUCOS } as CSSProperties}><button type="button" className="fil-r" onClick={(e) => abrir(i.id, e.currentTarget)}>
          <span className="fil-num">{k + 1}</span><Foto i={i} fotos={fotos} /><span className="q"><strong>{i.produtor}</strong><span>{[i.lugar, i.tipo].filter(Boolean).join(', ')}</span><Selo i={i} /></span><Selo i={i} /><Ver>Abrir</Ver>
        </button></li>))}</ol> : <p className="border-t p-7 text-center text-foreground/75">Os atendimentos pagos e os próximos desta pessoa aparecem aqui.</p>}
      {l.length > POUCOS && <button type="button" className="fil-mais" onClick={() => setTudo(!tudo)}>{tudo ? `Mostrar só os ${POUCOS} primeiros` : `Ver os outros ${l.length - POUCOS}`}</button>}
    </section>
  );
}

function Telas({ usarAntiga }: { usarAntiga: () => void }) {
  const { isAssistente } = useAuth(), passa = !isAssistente, nav = useNavigate(), [url, setUrl] = useSearchParams(), { toast } = useToast();
  usePainelAoVivo();
  const filas = useFilas(), d = filas.data, gravar = usePassar(), desfazer = useDesfazer(), [janela, setJanela] = useState<JanelaAberta | null>(null), [erro, setErro] = useState(''), alvo = useRef<HTMLDivElement>(null);
  const { data: fotos } = useFotosDosServicos([...new Set([...(d?.itens ?? []).map((i) => i.foto), ...(d?.operadores ?? []).flatMap((o) => o.tipos.map((t) => t.foto))].filter(Boolean))].map((foto) => ({ foto }) as Servico));
  const pedido = url.get('operador'), existe = (q: string | null) => !!q && !!d && (q === SEM || d.operadores.some((o) => o.id === q));
  // Sem escolha, abre a maior fila de quem está ativo.
  const maior = d?.operadores.filter((o) => o.ativo).sort((a, b) => daFila(d, b.id).length - daFila(d, a.id).length)[0], quem = existe(pedido) ? pedido! : maior && daFila(d!, maior.id).length ? maior.id : d && daFila(d, SEM).length ? SEM : maior?.id ?? SEM;
  const abrirFila = (q: string) => { setUrl({ operador: q }, { replace: true }); if (window.innerWidth < 900) requestAnimationFrame(() => alvo.current?.scrollIntoView?.({ behavior: semMovimento() ? 'auto' : 'smooth', block: 'start' })); };
  const abrirPassar = (p: Pedido) => { setErro(''); setJanela({ que: 'passar', pedido: p }); };

  const voltarAtras = (antes: Antes[], de: string, veio: string) => desfazer.mutate({ antes, de }, {
    onSuccess: (n) => { abrirFila(veio); toast(n === antes.length ? { title: 'Desfeito. Tudo voltou como estava.' } : { title: `${n} de ${antes.length} voltaram`, description: 'Os outros já foram iniciados ou mudados e ficaram como estão.' }); },
    onError: (e: Error) => toast({ title: 'Não foi desfeito', description: friendlyDbError(e), variant: 'destructive' }),
  });
  const passar = (ids: string[], para: string) => { if (gravar.isPending) return; const veio = quem; setErro(''); gravar.mutate({ ids, para }, {
    onSuccess: (antes) => {
      setJanela(null); abrirFila(para);
      toast({ duration: 12000, title: `${antes.length} ${antes.length === 1 ? 'passado' : 'passados'} para ${d?.operadores.find((o) => o.id === para)?.nome ?? 'o operador'}`, action: <ToastAction altText="Desfazer a passagem" className="h-11 px-4 text-base" onClick={() => voltarAtras(antes, para, veio)}>Desfazer</ToastAction> });
    },
    onError: (e: Error) => setErro(`Nada foi passado. ${friendlyDbError(e)}`),
  }); };

  const item = janela?.que === 'item' ? d?.itens.find((i) => i.id === janela.id) : undefined, dono = d?.operadores.find((o) => o.id === quem);
  return (
    <div className="fil srv space-y-4">
      <header className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Atendimentos por operador</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      {filas.isError && <Falhou texto={d ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar as filas. Nada foi perdido.'} tentar={() => void filas.refetch()} />}
      {!d ? !filas.isError && <div role="status" aria-label="Carregando as filas" className="space-y-4"><Skeleton className="h-44 rounded-2xl" /><div className="fil-grade"><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" /></div></div>
        : !d.operadores.length && !d.itens.length ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Nenhum atendimento pronto e nenhum operador com atendimentos neste ano.</p> : (
          <>
            <Aviso d={d} passa={passa} ir={abrirFila} escolher={(de) => abrirPassar({ filtro: 'todos', marcados: [], de })} />
            <div className="fil-grade">
              <Pessoas d={d} quem={quem} ir={abrirFila} />
              <div ref={alvo} className="scroll-mt-20"><FilaAberta key={quem} d={d} quem={quem} fotos={fotos} passa={passa} abrir={(id, de) => setJanela({ que: 'item', id, de })} lista={(de) => setJanela({ que: 'lista', de })} passar={(de) => abrirPassar({ filtro: quem, marcados: quem === SEM ? [] : daFila(d, quem).map((i) => i.id), de })} /></div>
            </div>
          </>)}
      {d && janela?.que === 'item' && item && <JanelaPronto i={item} operador={d.operadores.find((o) => o.id === item.operador)} de={janela.de} fotos={fotos} fechar={() => setJanela(null)}
        abrir={passa ? () => nav(`/services?detail=${item.id}`) : undefined} escolher={passa && semQuem(d).includes(item) ? () => abrirPassar({ filtro: item.operador ?? SEM, marcados: [item.id], direto: true, de: janela.de }) : undefined} />}
      {d && janela?.que === 'lista' && dono && <JanelaLista o={dono} itens={daFila(d, dono.id)} de={janela.de} fechar={() => setJanela(null)} />}
      {d && janela?.que === 'passar' && <Distribuir d={d} pedido={janela.pedido} fotos={fotos} gravando={gravar.isPending} erro={erro} fechar={() => setJanela(null)} passar={passar} />}
    </div>
  );
}

export default function FieldServicesPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><FilasAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Telas usarAntiga={() => trocar(true)} /></AppLayout>;
}
