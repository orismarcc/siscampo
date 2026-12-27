import { Suspense, useEffect, useRef, useState, type ComponentType } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Image as Imagem, ListPlus, Loader2, MoreHorizontal, Paperclip, Search, Trash2, UserPlus } from 'lucide-react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import '@/components/analises/analises.css';
import '@/components/sefaz/sefaz.css';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Falhou, TECLA, Voltar } from '@/components/entregas/Pecas';
import '@/components/entregas/entregas.css';
import { AppLayout } from '@/components/layout/AppLayout';
import { JanelaAtendimento, JanelaFicha, JanelaPassar, JanelaPessoa, type Passando } from '@/components/sefaz/Janelas';
import { Colunas, Linhas, Ver } from '@/components/sefaz/Pecas';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastAction } from '@/components/ui/toast';
import { Bloco, Composicao, Destaque, DestaqueLinha, DestaqueNumero } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useAchar, useAno, useDevolver, useExcluirPessoa, useGuardarPessoa, useLista, useMudar, useRegistrar, useSemana, useTirar } from '@/hooks/useSefaz';
import { LIMITE_COMPROVANTE_MB, abrirSefazComprovante, useDeleteSefazComprovante, useSefazComprovantes, useUploadSefazComprovantes, type SefazComprovante } from '@/hooks/useSupabaseData';
import { dataCurta, diaDeHoje } from '@/lib/dams';
import { friendlyDbError } from '@/lib/dbErrors';
import { MESES, TIPOS, diaDaSemana, diaValido, diasVisiveis, fimDoMes, mesValido, mesesSemFolha, nomeDoMes, partesDosTipos, quantos, type Achado, type Atendimento, type DadosDaPessoa, type Lista, type Registro, type Resposta } from '@/lib/sefaz';
import { telaSobDemanda } from '@/lib/telas';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SefazAntiga = telaSobDemanda(() => import('@/pages/SefazAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const VISUAL = 'siscampo:sefaz', PARTE = 50, ACHADOS = 6;
const abreviado = (m: number) => MESES[m - 1].slice(0, 3);
/** A janela aberta fica no histórico do aparelho: o botão Voltar do celular fecha a janela, não a tela. */
type Aberta = { que: 'registrar'; id: string; nome: string; lugar: string | null; ja?: number } | { que: 'mudar'; a: Atendimento } | { que: 'pessoa'; id: string | null; nome?: string; lista?: boolean } | { que: 'passar' };
type Estado = { daqui?: boolean; j?: Aberta } | null;

/** O dia de hoje, mesmo com a tela aberta de um dia para o outro. */
function useHoje() {
  const [hoje, setHoje] = useState(() => diaDeHoje());
  useEffect(() => { const ver = () => setHoje(diaDeHoje()), t = setInterval(ver, 20000); document.addEventListener('visibilitychange', ver); return () => { clearInterval(t); document.removeEventListener('visibilitychange', ver); }; }, []);
  return hoje;
}

/** Quantos, de quantas pessoas e de que serviço. */
const Soma = ({ d }: { d: Lista }) => { const partes = partesDosTipos(d.tipos); return <><DestaqueNumero texto={d.total.toLocaleString('pt-BR')} legenda={`${d.total === 1 ? 'atendimento' : 'atendimentos'}${d.total ? ` de ${quantos(d.pessoas, 'pessoa', 'pessoas')}` : ''}`} />{partes.length > 1 && <Composicao partes={partes} />}{partes.length > 0 && <dl>{partes.map((p) => <DestaqueLinha key={p.nome} nome={p.nome} cor={partes.length > 1 ? p.cor : undefined}>{p.valor}</DestaqueLinha>)}</dl>}</>; };

/** As folhas assinadas do mês. */
function Folhas({ mes, aviso }: { mes: string; aviso: () => void }) {
  const { canDelete } = useAuth(), { toast } = useToast(), qc = useQueryClient(), { data, isError, refetch } = useSefazComprovantes(), enviar = useUploadSefazComprovantes(), remover = useDeleteSefazComprovante(), [tirar, setTirar] = useState<SefazComprovante | null>(null), arquivo = useRef<HTMLInputElement>(null);
  const l = data?.filter((c) => c.mes.startsWith(mes)) ?? [], renova = () => { void qc.invalidateQueries({ queryKey: ['sefaz_services'] }); };
  return (
    <Bloco icone={Paperclip} titulo="Folha assinada" legenda={!data ? undefined : l.length ? quantos(l.length, 'arquivo anexado', 'arquivos anexados') : 'Ainda não foi anexada'}>
      {isError && !data ? <Falhou texto="Não foi possível ver as folhas." tentar={() => void refetch()} /> : !data ? <Skeleton className="h-12 rounded-xl" /> : <>
        {l.length > 0 && <ul className="sef-lst mb-3">{l.map((c) => <li key={c.id} className="flex items-center"><button type="button" className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3.5 text-left" onClick={() => { abrirSefazComprovante(c).catch(() => toast({ title: 'Não foi possível abrir o arquivo', variant: 'destructive' })); }}>{c.mime_type === 'application/pdf' ? <FileText aria-hidden className="h-5 w-5 shrink-0" /> : <Imagem aria-hidden className="h-5 w-5 shrink-0" />}<span className="min-w-0 flex-1 break-words">{c.file_name}</span><Ver>Abrir</Ver></button>{canDelete && <button type="button" className="grid h-12 w-12 shrink-0 place-items-center text-destructive" aria-label={`Remover ${c.file_name}`} onClick={() => setTirar(c)}><Trash2 aria-hidden className="h-5 w-5" /></button>}</li>)}</ul>}
        <input ref={arquivo} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" data-testid="folha" onChange={(e) => { const arquivos = Array.from(e.target.files ?? []); e.target.value = ''; if (arquivos.length) enviar.mutate({ mes, arquivos }, { onSettled: () => { renova(); aviso(); } }); }} />
        <button type="button" className={`${TECLA} w-full sm:w-auto`} disabled={enviar.isPending} onClick={() => arquivo.current?.click()}>{enviar.isPending ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <Paperclip aria-hidden className="h-5 w-5" />}{enviar.isPending ? 'Enviando' : l.length ? 'Anexar outra' : 'Anexar foto ou PDF'}</button>
        <p className="mt-2 text-[15px] text-foreground/75">Até {LIMITE_COMPROVANTE_MB} MB cada.</p></>}
      <ConfirmDialog open={!!tirar} onOpenChange={(o) => { if (!o) setTirar(null); }} title="Remover a folha?" description={`O arquivo ${tirar?.file_name ?? ''} será apagado. Não dá para desfazer.`} confirmLabel="Remover" variant="destructive" onConfirm={() => { if (tirar) remover.mutate(tirar, { onSettled: renova }); setTirar(null); }} />
    </Bloco>
  );
}

function Sefaz({ usarAntiga }: { usarAntiga: () => void }) {
  const [url] = useSearchParams(), local = useLocation(), nav = useNavigate(), { toast } = useToast(), hoje = useHoje(), estado = local.state as Estado, j = estado?.j;
  const dia = diaValido(url.get('dia') ?? '', hoje) ? url.get('dia')! : hoje, mes = mesValido(url.get('mes') ?? '', hoje) ? url.get('mes')! : null, pessoa = url.get('pessoa');
  // A busca fica na memória da página, nunca no endereço: pode ser o nome ou o documento de alguém.
  const [texto, setTexto] = useState(''), [busca, setBusca] = useState(''), [mostra, setMostra] = useState(ACHADOS), [limite, setLimite] = useState(PARTE), [ano, setAno] = useState(Number(hoje.slice(0, 4))), [erro, setErro] = useState(''), [novos, setNovos] = useState<string[]>([]), [excluir, setExcluir] = useState<string | null>(null), [passando, setPassando] = useState<Passando>({ dia: '', tipo: TIPOS[0], feitos: [] }), [rapido, setRapido] = useState('');
  const de = useRef<HTMLElement | null>(null), campo = useRef<HTMLInputElement>(null), ocupado = useRef(false), envio = useRef({ id: '', texto: '' });
  useEffect(() => { if (texto.trim() === busca) return; const t = setTimeout(() => { setBusca(texto.trim()); setMostra(ACHADOS); setLimite(PARTE); }, texto.trim() ? 220 : 0); return () => clearTimeout(t); }, [texto, busca]);

  const achados = useAchar(mes ? '' : busca, dia, busca ? mostra : 3, !mes), lista = useLista(mes ? `${mes}-01` : dia, mes ? fimDoMes(mes) : dia, mes ? busca : '', limite), semana = useSemana(dia), noAno = useAno(ano), d = lista.data;
  const registra = useRegistrar(), tira = useTirar(), devolve = useDevolver(), muda = useMudar(), guarda = useGuardarPessoa(), exclui = useExcluirPessoa(), gravando = registra.isPending || tira.isPending || muda.isPending || guarda.isPending || exclui.isPending;

  const ir = (x: Record<string, string | null>, s?: Estado) => { const q = new URLSearchParams(url); Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); nav(`/sefaz${`${q}` && `?${q}`}`, { state: s ?? null }); };
  const trocar = (x: Record<string, string | null>) => { setTexto(''); setBusca(''); setLimite(PARTE); setNovos([]); ir(x); };
  const abrir = (x: Aberta, el?: HTMLElement | null) => { if (el) de.current = el; setErro(''); ir({}, { daqui: true, j: x }); };
  const abrirFicha = (id: string, el?: HTMLElement | null) => { if (el) de.current = el; setErro(''); ir({ pessoa: id }, { daqui: true }); };
  // Quem apertou Voltar enquanto gravava já fechou a janela: não volta outra vez.
  const aqui = useRef(local.key); aqui.current = local.key;
  const fechar = () => { if (aqui.current !== local.key) return; setErro(''); if (estado?.daqui) nav(-1); else ir({ pessoa: null }); };

  const falhou = (titulo: string) => (e: unknown) => { toast({ title: titulo, description: friendlyDbError(e), variant: 'destructive', className: '!pointer-events-auto' }); };
  const avisar = (title: string, description: string, desfazer: () => Promise<unknown>) => { let foi = false; toast({ duration: 12000, className: '!pointer-events-auto', title, description, action: <ToastAction altText="Desfazer" className="h-11 px-4 text-base" onClick={() => { if (foi) return; foi = true; desfazer().then(() => toast({ title: 'Desfeito' }), falhou('Não foi desfeito')); }}>Desfazer</ToastAction> }); };
  // O segundo toque pode chegar antes de o botão travar: quem segura é `ocupado`.
  const umPorVez = async <T,>(f: () => Promise<T>): Promise<T | null> => { if (ocupado.current) return null; ocupado.current = true; setErro(''); try { return await f(); } catch (e) { setErro(`Nada foi guardado. ${friendlyDbError(e)}`); return null; } finally { ocupado.current = false; } };
  // Enviar de novo a mesma coisa usa o mesmo número, e o banco não repete; depois de gravar, é outro envio.
  const mandar = async (id: string, r: Registro, mesmoAssim: boolean): Promise<Resposta> => {
    const t = JSON.stringify([id, r, mesmoAssim]); if (envio.current.texto !== t) envio.current = { id: crypto.randomUUID(), texto: t };
    const x = await registra.mutateAsync({ envio: envio.current.id, pessoa: id, r, mesmoAssim }); envio.current = { id: '', texto: '' }; if (x.ids.length) setNovos(x.ids); return x;
  };
  const avisaRegistro = (nome: string, r: Registro, x: Resposta) => avisar(x.ids.length > 1 ? `${x.ids.length} registrados` : 'Registrado', `${r.tipo}: ${nome}`, () => tira.mutateAsync(x.ids));

  const toque = async (p: Achado, el: HTMLElement) => {
    if (ocupado.current) return; setRapido(p.id);
    const r = { tipo: TIPOS[0], dia, quantas: 1, nota: '' }, x = await umPorVez(() => mandar(p.id, r, false)); setRapido('');
    if (!x) return;
    if (!x.ids.length) { abrir({ que: 'registrar', id: p.id, nome: p.nome, lugar: p.lugar, ja: x.ja }, el); return; }
    avisaRegistro(p.nome, r, x); setTexto(''); setBusca(''); campo.current?.focus({ preventScroll: true });
  };
  const registrar = (p: { id: string; nome: string }) => async (r: Registro, mesmoAssim: boolean) => { const x = await umPorVez(() => mandar(p.id, r, mesmoAssim)); if (x?.ids.length) { fechar(); setTexto(''); setBusca(''); avisaRegistro(p.nome, r, x); } return x; };
  const mudar = (a: Atendimento) => async (r: Registro) => { const v = await umPorVez(() => muda.mutateAsync({ id: a.id, r })); if (v) { setNovos([a.id]); fechar(); avisar('Guardado', a.nome, () => muda.mutateAsync({ id: a.id, r: { tipo: a.tipo, dia: a.dia, nota: a.nota ?? '' }, versao: v })); } };
  const tirar = (a: Atendimento) => async () => { const l = await umPorVez(() => tira.mutateAsync([a.id])); if (l) { fechar(); avisar('Atendimento tirado', `${a.tipo}: ${a.nome}`, () => devolve.mutateAsync(l)); } };
  const guardarPessoa = (x: Extract<Aberta, { que: 'pessoa' }>) => async (dados: Partial<DadosDaPessoa>) => {
    const id = await umPorVez(() => guarda.mutateAsync({ id: x.id, dados })); if (!id) return;
    toast({ title: x.id ? 'Dados guardados' : 'Pessoa cadastrada' });
    // Cadastro novo segue direto para o registro; vindo da lista de papel, volta para ela.
    if (x.id || x.lista) fechar(); else nav(local.pathname + local.search, { replace: true, state: { daqui: true, j: { que: 'registrar', id, nome: dados.name, lugar: dados.location } } });
  };
  const apagar = async () => { const id = pessoa; setExcluir(null); if (!id || ocupado.current) return; ocupado.current = true; try { await exclui.mutateAsync(id); fechar(); toast({ title: 'Cadastro excluído' }); } catch (e) { falhou('Não foi excluído')(e); } finally { ocupado.current = false; } };

  const linhas = (data: boolean) => d && <>
    {d.itens.length ? <Linhas l={d.itens} data={data} novos={novos} abrir={(a, el) => abrir({ que: 'mudar', a }, el)} /> : <p className="rounded-2xl border-[1.5px] border-dashed p-6 text-center">{!d.total ? `Nenhum atendimento ${data ? 'neste mês' : dia === hoje ? 'hoje ainda' : 'neste dia'}.` : 'Ninguém encontrado com esse nome.'}</p>}
    {d.itens.length < d.achados && <button type="button" className={`${TECLA} mt-3 w-full sm:w-auto`} disabled={lista.isPlaceholderData} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {d.achados - d.itens.length})</button>}
  </>;
  const falhaDaLista = lista.isError && <Falhou texto={d ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar os atendimentos. Nada foi apagado.'} tentar={() => { void lista.refetch(); void semana.refetch(); }} />;
  const caixa = (rotulo: string, dica: string) => <div className="relative"><Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input ref={campo} type="search" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={dica} aria-label={rotulo} className="h-14 rounded-xl border-[1.5px] bg-card pl-12 text-lg" /></div>;
  const y = noAno.data, sem = y ? mesesSemFolha(ano, y.meses, hoje) : [], anos = [...new Set([Number(hoje.slice(0, 4)), ano, ...(y?.anos ?? [])])].sort((a, b) => b - a), temAntes = y?.meses.some((m) => m.antes), chaveMes = (m: number) => `${ano}-${String(m).padStart(2, '0')}`;

  return (
    <div className="sef space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        {mes && <div className="w-full"><Voltar onClick={() => trocar({ mes: null })}>Voltar para o balcão</Voltar></div>}
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">{mes ? nomeDoMes(mes) : 'SEFAZ'}</h1>
        {!mes && <Button className="vivo-tecla h-12 px-4 text-base" onClick={(e) => abrir({ que: 'pessoa', id: null }, e.currentTarget)}><UserPlus aria-hidden className="mr-1.5 h-5 w-5" />Nova pessoa</Button>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      {falhaDaLista}
      {erro && !j && <p role="alert" className="rounded-xl border-[1.5px] border-destructive bg-card p-3 font-semibold">{erro}</p>}

      {mes ? (
        !d ? !lista.isError && <div role="status" aria-label="Carregando o mês" className="space-y-4"><Skeleton className="h-52 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div> : <>
          <Destaque valor={d.total}><h2 className="text-lg font-bold">Atendimentos do mês</h2><Soma d={d} /></Destaque>
          <Folhas mes={mes} aviso={() => setNovos([])} />
          <Button className="vivo-tecla h-14 w-full text-lg sm:w-auto sm:px-6" onClick={(e) => { setPassando({ dia: hoje.startsWith(mes) ? hoje : '', tipo: TIPOS[0], feitos: [] }); abrir({ que: 'passar' }, e.currentTarget); }}><ListPlus aria-hidden className="mr-2 h-6 w-6" />Passar uma lista</Button>
          {d.total > 0 && caixa('Buscar neste mês', 'Nome, documento ou assentamento')}
          <section aria-busy={lista.isPlaceholderData} className={`transition-opacity duration-200 ${lista.isPlaceholderData ? 'opacity-60' : ''}`}><h2 className="mb-2.5 text-[19px] font-bold" aria-live="polite">{busca ? quantos(d.achados, 'encontrado', 'encontrados') : 'Todos do mês'}</h2>{linhas(true)}</section>
        </>
      ) : <>
        {!semana.data ? !semana.isError ? <div role="status" aria-label="Carregando o dia"><Skeleton className="h-64 rounded-2xl" /></div> : <Falhou texto="Não foi possível carregar a semana." tentar={() => void semana.refetch()} /> : (
          <Destaque valor={`${dia}/${d?.total ?? ''}`}>
            <h2 className="text-lg font-bold">{dia === hoje ? 'Atendidos hoje' : `Atendidos em ${dataCurta(dia)}`}</h2>
            <div className="sef-topo"><div>{d ? <Soma d={d} /> : !lista.isError && <Skeleton className="mt-2 h-32 rounded-xl" />}{d?.total === 0 && semana.data.anterior && <button type="button" className="sef-ver" onClick={() => trocar({ dia: semana.data!.anterior })}>O último foi em {dataCurta(semana.data.anterior, semana.data.anterior.slice(0, 4) !== hoje.slice(0, 4))}<ChevronRight aria-hidden className="h-5 w-5" /></button>}</div>
              <Colunas escolhida={dia} escolher={(x) => trocar({ dia: x === hoje ? null : x })} l={diasVisiveis(semana.data.dias, dia, hoje).map((x) => ({ id: x.dia, n: x.n, vazia: x.dia > hoje, nome: <>{x.dia === hoje ? 'Hoje' : diaDaSemana(x.dia)}<br />{x.dia.slice(8)}<span className="sef-mes">/{x.dia.slice(5, 7)}</span></>, descricao: `${diaDaSemana(x.dia)}, ${dataCurta(x.dia)}: ${quantos(x.n, 'atendimento', 'atendimentos')}` }))} /></div>
          </Destaque>)}

        <section className="rounded-2xl border-[1.5px] bg-card p-4 sm:p-5">
          <h2 className="mb-3 text-[21px] font-bold tracking-tight">{dia === hoje ? 'Quem chegou?' : `Registrar em ${dataCurta(dia)}`}</h2>{caixa('Buscar pessoa', 'Digite o nome')}
          {achados.isError ? <div className="mt-3"><Falhou texto="Não foi possível buscar." tentar={() => void achados.refetch()} /></div> : !achados.data ? <Skeleton className="mt-3 h-40 rounded-xl" /> : achados.data.total === 0 ? <div className="mt-3 flex flex-wrap items-center gap-3"><p className="flex-[1_1_200px]">{busca ? `Ninguém encontrado com "${busca}".` : 'Ninguém cadastrado ainda.'}</p><button type="button" className={TECLA} onClick={(e) => abrir({ que: 'pessoa', id: null, nome: /\d/.test(busca) ? '' : busca }, e.currentTarget)}><UserPlus aria-hidden className="h-5 w-5" />Cadastrar pessoa</button></div> : <>
            <p className="mb-2 mt-3 text-[15px] text-foreground/75" aria-live="polite">{busca ? quantos(achados.data.total, 'pessoa encontrada', 'pessoas encontradas') : 'Quem mais veio nos últimos meses'}</p>
            <ul className={`sef-res transition-opacity duration-200 ${achados.isPlaceholderData ? 'opacity-60' : ''}`}>{achados.data.pessoas.map((p) => <li key={p.id}>
              <button type="button" className="sef-quem" onClick={(e) => abrirFicha(p.id, e.currentTarget)}><strong className="block break-words text-[17px] leading-tight">{p.nome}</strong><span className="block text-[15px] text-foreground/75">{[p.lugar, p.no_dia.length ? `já veio ${dia === hoje ? 'hoje' : 'neste dia'}` : p.ultima ? `última vez em ${dataCurta(p.ultima)}` : 'primeira vez'].filter(Boolean).join(', ')}</span><Ver>Ver ficha</Ver></button>
              <span className="sef-teclas"><Button className="vivo-tecla px-4 text-base" disabled={!!rapido || achados.isPlaceholderData} aria-label={`Registrar Nota Fiscal para ${p.nome}`} onClick={(e) => void toque(p, e.currentTarget)}>{rapido === p.id && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}Nota Fiscal</Button><button type="button" className={TECLA} disabled={achados.isPlaceholderData} aria-label={`Outro registro para ${p.nome}`} onClick={(e) => abrir({ que: 'registrar', id: p.id, nome: p.nome, lugar: p.lugar }, e.currentTarget)}>Outro</button></span></li>)}</ul>
            {busca && achados.data.pessoas.length < achados.data.total && <button type="button" className={`${TECLA} mt-1 w-full sm:w-auto`} disabled={achados.isPlaceholderData} onClick={() => setMostra((n) => n + 20)}>Mostrar mais (faltam {achados.data.total - achados.data.pessoas.length})</button>}</>}
        </section>

        <section aria-busy={lista.isPlaceholderData} className={`transition-opacity duration-200 ${lista.isPlaceholderData ? 'opacity-60' : ''}`}>
          <div className="mb-2.5 flex flex-wrap items-center gap-2"><h2 className="flex-[1_1_180px] text-[19px] font-bold tracking-tight">{dia === hoje ? 'Lista de hoje' : `Lista de ${dataCurta(dia)}`}</h2>
            {semana.data?.anterior && <button type="button" className={TECLA} onClick={() => trocar({ dia: semana.data!.anterior })}><ChevronLeft aria-hidden className="h-5 w-5" />Dia anterior</button>}
            {dia !== hoje && <button type="button" className={TECLA} onClick={() => trocar({ dia: null })}>Voltar para hoje</button>}
            <input type="date" aria-label="Escolher o dia" className="sef-sel" max={hoje} value={dia} onChange={(e) => { if (diaValido(e.target.value, hoje)) trocar({ dia: e.target.value === hoje ? null : e.target.value }); }} /></div>
          {d ? linhas(false) : !lista.isError && <Skeleton className="h-40 rounded-xl" />}
        </section>

        <div className="sef-ano"><Bloco icone={CalendarDays} titulo={<>O ano de {ano}</>} legenda={y ? `${quantos(y.total, 'atendimento', 'atendimentos')} de ${quantos(y.pessoas, 'pessoa', 'pessoas')}. Toque num mês para abrir.` : undefined}>
          {noAno.isError && !y ? <Falhou texto="Não foi possível carregar o ano." tentar={() => void noAno.refetch()} /> : !y ? <Skeleton className="h-40 rounded-xl" /> : <div className="space-y-4">
            {anos.length > 1 && <select aria-label="Ano" className="sef-sel" value={ano} onChange={(e) => setAno(Number(e.target.value))}>{anos.map((a) => <option key={a}>{a}</option>)}</select>}
            {sem.length > 0 && <div className="sef-aviso flex flex-wrap items-center gap-3"><p className="flex-[1_1_220px]">{quantos(sem.length, 'mês sem', 'meses sem')} a folha assinada: {sem.map((m) => abreviado(m.mes).toLowerCase()).join(', ')}</p><button type="button" className={TECLA} onClick={() => { trocar({ mes: chaveMes(sem.at(-1)!.mes), dia: null }); scrollTo(0, 0); }}>Anexar a de {MESES[sem.at(-1)!.mes - 1].toLowerCase()}<ChevronRight aria-hidden className="h-5 w-5" /></button></div>}
            <Colunas altura={96} escolher={(m) => { trocar({ mes: m, dia: null }); scrollTo(0, 0); }} l={y.meses.map((m) => ({ id: chaveMes(m.mes), n: m.n, antes: m.antes, vazia: chaveMes(m.mes) > hoje.slice(0, 7), nome: abreviado(m.mes), descricao: `${MESES[m.mes - 1]}: ${quantos(m.n, 'atendimento', 'atendimentos')}${m.antes ? `, ${m.antes} no ano anterior` : ''}${m.folhas ? ', com folha assinada' : ''}` }))} />
            {temAntes && <p className="flex flex-wrap gap-x-5 text-[15px]"><span><i aria-hidden className="mr-2 inline-block h-3 w-3 rounded-[3px] bg-[#4f9a43]" />{ano}</span><span><i aria-hidden className="mr-2 inline-block h-3 w-3 rounded-[3px] bg-[#c9d3c6]" />{ano - 1}</span></p>}
            <dl>{partesDosTipos(y.tipos).map((p) => <DestaqueLinha key={p.nome} nome={p.nome}>{p.valor.toLocaleString('pt-BR')}</DestaqueLinha>)}</dl></div>}
        </Bloco></div>
      </>}

      {pessoa && !j && <JanelaFicha key={pessoa} id={pessoa} de={de.current} gravando={gravando} fechar={fechar} registrar={(p) => abrir({ que: 'registrar', ...p })} editar={() => abrir({ que: 'pessoa', id: pessoa })} abrir={(a) => abrir({ que: 'mudar', a })} excluir={setExcluir} />}
      {j?.que === 'registrar' && <JanelaAtendimento key={local.key} nome={j.nome} lugar={j.lugar} dia={dia} ja={j.ja} de={de.current} gravando={gravando} erro={erro} fechar={fechar} registrar={registrar(j)} mudar={() => undefined} tirar={() => undefined} />}
      {j?.que === 'mudar' && <JanelaAtendimento key={local.key} nome={j.a.nome} lugar={j.a.lugar} dia={j.a.dia} a={j.a} de={de.current} gravando={gravando} erro={erro} fechar={fechar} registrar={async () => null} mudar={(r) => void mudar(j.a)(r)} tirar={() => void tirar(j.a)()} ficha={pessoa ? undefined : () => abrirFicha(j.a.pessoa)} />}
      {j?.que === 'pessoa' && <JanelaPessoa key={local.key} id={j.id} nome={j.nome} de={de.current} gravando={gravando} erro={erro} fechar={fechar} guardar={(x) => void guardarPessoa(j)(x)} />}
      {j?.que === 'passar' && mes && <JanelaPassar mes={mes} p={passando} mudar={setPassando} de={de.current} fechar={() => { const n = passando.feitos.length; fechar(); if (n) toast({ title: n === 1 ? '1 nome entrou na lista' : `${n} nomes entraram na lista` }); }} registrar={(a, r, m) => mandar(a.id, r, m)} tirar={async (ids) => { await tira.mutateAsync(ids); }} nova={(nome) => abrir({ que: 'pessoa', id: null, nome, lista: true })} />}
      <ConfirmDialog open={!!excluir} onOpenChange={(o) => { if (!o) setExcluir(null); }} title={`Excluir ${excluir}?`} description="O cadastro sai da SEFAZ. Não dá para desfazer. O cadastro em Produtores não muda." confirmLabel="Excluir" variant="destructive" onConfirm={() => void apagar()} />
    </div>
  );
}

export default function SEFAZPage() {
  // Tela nova ou a antiga; a escolha fica guardada neste aparelho.
  const [antiga, setAntiga] = useState(() => { try { return localStorage.getItem(VISUAL) === 'antiga'; } catch { return false; } });
  const trocar = (v: boolean) => {
    try { localStorage.setItem(VISUAL, v ? 'antiga' : 'nova'); } catch { /* sem armazenamento: vale até recarregar */ }
    setAntiga(v);
  };
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><SefazAntiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Sefaz usarAntiga={() => trocar(true)} /></AppLayout>;
}
