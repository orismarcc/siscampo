import { Suspense, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Copy, Eye, Loader2, Mail, MapPin, MoreHorizontal, Paperclip, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import '@/components/analises/analises.css';
import '@/components/entregas/entregas.css';
import '@/components/sefaz/sefaz.css';
import '@/components/associacoes/associacoes.css';
import { Janela } from '@/components/analises/Janela';
import { AssociacaoFormDialog } from '@/components/associacoes/AssociacaoFormDialog';
import { AtendimentoDialog } from '@/components/associacoes/AtendimentosAssociacao';
import { DocumentoDialog } from '@/components/associacoes/ChecklistRegularizacao';
import { AnelRegularidade, SituacaoBadge, dataBR, fmtNum } from '@/components/associacoes/comum';
import { JanelaDocumento, comoEsta } from '@/components/associacoes/JanelaDocumento';
import { AcessoAoCaderno, ProdutoresDaAssociacao } from '@/components/associacoes/CadernoDaAssociacao';
import { CessaoDialog } from '@/components/associacoes/MaquinasCedidas';
import { Contato, Seta, Sinal, SiteOficial, Uso, Vazio } from '@/components/associacoes/Pecas';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Dados, Falhou, TECLA, Voltar } from '@/components/entregas/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { abrirArquivoAssociacao, useAtendimentosDa, useCessoes, useExcluirAssociacao, useExcluirAtendimentoAssociacao, useExcluirCessao, useSalvarCessao } from '@/hooks/useAssociacoes';
import { useHoje } from '@/hooks/useHoje';
import { useDemandTypes, useMachinery, useProducers, useSettlements } from '@/hooks/useSupabaseData';
import { useDocumentacao, useVisual } from '@/hooks/useTelaAssociacoes';
import { useToast } from '@/hooks/use-toast';
import { CATEGORIAS_CHECKLIST, calcularMetricas, formatarCnpj, quandoVence, tipoAssociacao, type Associacao, type AtendimentoAssociacao, type Cessao, type DocumentoAssociacao, type ItemChecklist, type SituacaoItem } from '@/lib/associacoes';
import { friendlyDbError } from '@/lib/dbErrors';
import { situacaoDe } from '@/lib/caderno';
import { quantos } from '@/lib/sefaz';
import { telaSobDemanda } from '@/lib/telas';
import { statusVencimento } from '@/lib/vencimento';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Antiga = telaSobDemanda(() => import('@/pages/AssociacaoAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
type Aba = 'regularizacao' | 'maquinas' | 'atendimentos' | 'produtores' | 'dados';
const ABAS: Aba[] = ['regularizacao', 'maquinas', 'atendimentos', 'produtores', 'dados'], PARTE = 30;
type Nome = { id: string; name: string; patrimony_number?: string | null; is_active?: boolean | null };
const Titulo = ({ children }: { children: ReactNode }) => <h2 className="mb-2.5 mt-5 text-[19px] font-bold tracking-tight first:mt-0">{children}</h2>;

/** Máquinas da associação: ceder, devolver e quanto cada uma trabalhou. */
function Maquinas({ a, cessoes, ats, hoje }: { a: Associacao; cessoes: Cessao[]; ats: AtendimentoAssociacao[]; hoje: string }) {
  const { canDelete } = useAuth(), { toast } = useToast(), { data } = useMachinery(), maquinas = (data ?? []) as Nome[], salvar = useSalvarCessao(), excluir = useExcluirCessao(), ocupado = useRef(false), de = useRef<HTMLElement | null>(null);
  const [mudando, setMudando] = useState<Cessao | null | undefined>(undefined), [volta, setVolta] = useState<{ c: Cessao; dia: string } | null>(null), [tirar, setTirar] = useState<Cessao | null>(null);
  const minhas = cessoes.filter((c) => c.associacao_id === a.id), com = minhas.filter((c) => !c.data_devolucao), antes = minhas.filter((c) => c.data_devolucao), ocupadas = new Set(cessoes.filter((c) => !c.data_devolucao).map((c) => c.machinery_id)), uso = new Map(calcularMetricas(ats).porMaquina.map((m) => [m.chave, m]));
  const nome = (id: string) => { const m = maquinas.find((x) => x.id === id); return m ? `${m.name}${m.patrimony_number ? ` (${m.patrimony_number})` : ''}` : data ? 'Máquina removida' : 'Máquina'; };
  const devolver = async () => {
    if (!volta || ocupado.current) return; ocupado.current = true; const { c, dia } = volta;
    try { await salvar.mutateAsync({ id: c.id, dados: { associacao_id: a.id, machinery_id: c.machinery_id, data_cessao: c.data_cessao, data_devolucao: dia, observacao: c.observacao } }); setVolta(null); } catch { /* aviso já exibido */ } finally { ocupado.current = false; }
  };
  const linha = (c: Cessao) => { const u = uso.get(c.machinery_id); return <li key={c.id} className="p-3.5"><strong className="block break-words text-[17px] leading-tight">{nome(c.machinery_id)}</strong><p className="text-[15px] text-foreground/75">Cedida em {dataBR(c.data_cessao)}{c.data_devolucao && `, devolvida em ${dataBR(c.data_devolucao)}`}</p><p>{u ? `Trabalhou ${fmtNum(u.horas)} h em ${quantos(u.atendimentos, 'atendimento', 'atendimentos')}` : 'Nenhum uso registrado'}</p>{c.observacao && <p className="break-words text-[15px]">{c.observacao}</p>}
    <div className="mt-2 flex flex-wrap gap-2">{!c.data_devolucao && <button type="button" className={TECLA} aria-label={`Devolver ${nome(c.machinery_id)}`} onClick={(e) => { de.current = e.currentTarget; setVolta({ c, dia: hoje }); }}><Undo2 aria-hidden className="h-5 w-5" />Devolver</button>}{c.termo_path && <button type="button" className={TECLA} onClick={() => { abrirArquivoAssociacao(c.termo_path!).catch((e) => toast({ title: 'Não foi possível abrir o termo', description: friendlyDbError(e), variant: 'destructive' })); }}><Eye aria-hidden className="h-5 w-5" />Ver termo</button>}<button type="button" className="ass-ic" aria-label={`Editar ${nome(c.machinery_id)}`} onClick={() => setMudando(c)}><Pencil aria-hidden className="h-5 w-5" /></button>{canDelete && <button type="button" className="ass-ic !text-destructive" aria-label={`Excluir ${nome(c.machinery_id)}`} onClick={() => setTirar(c)}><Trash2 aria-hidden className="h-5 w-5" /></button>}</div></li>; };
  const ruim = !!volta && (!volta.dia || volta.dia < volta.c.data_cessao || volta.dia > hoje);
  return <div className="space-y-3">
    <Button className="vivo-tecla h-12 text-base" onClick={() => setMudando(null)}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Ceder uma máquina</Button>
    {com.length ? <ul className="ass-lst">{com.map(linha)}</ul> : <Vazio>Nenhuma máquina com esta associação agora.</Vazio>}
    {antes.length > 0 && <section><Titulo>Já devolvidas</Titulo><ul className="ass-lst">{antes.map(linha)}</ul></section>}
    <CessaoDialog aberto={mudando !== undefined} associacaoId={a.id} cessao={mudando ?? null} maquinas={maquinas} ocupadas={ocupadas} onClose={() => setMudando(undefined)} />
    {volta && <Janela aberta de={de.current} fechar={() => { if (!salvar.isPending) setVolta(null); }} titulo="Registrar devolução" pe={<Button className="vivo-tecla text-base" disabled={ruim || salvar.isPending} onClick={() => void devolver()}>{salvar.isPending && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}Confirmar devolução</Button>}><p className="mb-3">{nome(volta.c.machinery_id)}</p><Label htmlFor="ass-dev" className="text-base font-semibold">Que dia voltou?</Label><Input id="ass-dev" type="date" className="mt-1.5 h-12 text-base" min={volta.c.data_cessao} max={hoje} value={volta.dia} onChange={(e) => setVolta({ ...volta, dia: e.target.value })} />{ruim && <p role="alert" className="mt-2 font-semibold">Escolha um dia entre {dataBR(volta.c.data_cessao)} e hoje.</p>}</Janela>}
    <ConfirmDialog open={!!tirar} onOpenChange={(o) => { if (!o) setTirar(null); }} title="Excluir este registro?" description="Use só para corrigir um lançamento errado. Se a máquina voltou, use Devolver, que guarda a história." confirmLabel="Excluir" variant="destructive" onConfirm={() => { if (tirar) excluir.mutate(tirar); setTirar(null); }} />
  </div>;
}

/** Atendimentos feitos pela associação aos associados. */
function Atendimentos({ a, ats, cessoes, hoje }: { a: Associacao; ats: AtendimentoAssociacao[]; cessoes: Cessao[]; hoje: string }) {
  const { canDelete } = useAuth(), nav = useNavigate(), tipos = (useDemandTypes().data ?? []) as Nome[], maquinas = (useMachinery().data ?? []) as Nome[], produtores = (useProducers().data ?? []) as Nome[], excluir = useExcluirAtendimentoAssociacao();
  const [mudando, setMudando] = useState<AtendimentoAssociacao | null | undefined>(undefined), [tirar, setTirar] = useState<AtendimentoAssociacao | null>(null), [limite, setLimite] = useState(PARTE), nome = (l: Nome[], id: string | null) => l.find((x) => x.id === id)?.name;
  const anos = [...new Set([Number(hoje.slice(0, 4)), ...ats.map((x) => Number(x.data_atendimento.slice(0, 4)))])].sort((x, y) => y - x);
  return <div className="space-y-4">
    <Button className="vivo-tecla h-12 text-base" onClick={() => setMudando(null)}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Registrar atendimento</Button>
    {!ats.length ? <Vazio>Nenhum atendimento registrado ainda.</Vazio> : <><section className="rounded-2xl border-[1.5px] bg-card p-4"><Uso lista={ats} hoje={hoje} anos={anos} /></section>
      <section><Titulo>{quantos(ats.length, 'atendimento', 'atendimentos')} ao todo</Titulo><ul className="ass-lst">{ats.slice(0, limite).map((x) => { const quem = x.produtor_nome || nome(produtores, x.producer_id) || 'Produtor'; return <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3.5"><div className="min-w-0 flex-[1_1_220px]"><strong className="block break-words leading-tight">{quem}</strong><span className="block text-[15px] text-foreground/75">{[dataBR(x.data_atendimento), nome(tipos, x.demand_type_id), nome(maquinas, x.machinery_id)].filter(Boolean).join(' · ')}</span><span className="font-semibold tabular-nums">{[x.horas != null && `${fmtNum(Number(x.horas))} h`, x.area_ha != null && `${fmtNum(Number(x.area_ha))} ha`, x.combustivel_litros != null && `${fmtNum(Number(x.combustivel_litros))} L`].filter(Boolean).join(' · ')}</span>{x.observacao && <span className="block break-words text-[15px]">{x.observacao}</span>}</div>
        {x.associado_id ? <p className="text-[15px]"><span className={`rounded-full px-2 py-0.5 font-semibold ${situacaoDe(x).cor}`}>{situacaoDe(x).rotulo}</span> lançado pela associação</p> : <div className="flex gap-2">{x.producer_id && <button type="button" className={`${TECLA} !px-3`} aria-label={`Ver cadastro de ${quem}`} onClick={() => nav(`/producers?produtor=${x.producer_id}`)}>Ver produtor<Seta /></button>}<button type="button" className="ass-ic" aria-label={`Editar atendimento de ${quem}`} onClick={() => setMudando(x)}><Pencil aria-hidden className="h-5 w-5" /></button>{canDelete && <button type="button" className="ass-ic !text-destructive" aria-label={`Excluir atendimento de ${quem}`} onClick={() => setTirar(x)}><Trash2 aria-hidden className="h-5 w-5" /></button>}</div>}</li>; })}</ul>
        {ats.length > limite && <button type="button" className={`${TECLA} mt-3 w-full sm:w-auto`} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {ats.length - limite})</button>}</section></>}
    <AtendimentoDialog aberto={mudando !== undefined} associacao={a} atendimento={mudando ?? null} cessoesAtivas={cessoes.filter((c) => c.associacao_id === a.id && !c.data_devolucao)} onClose={() => setMudando(undefined)} />
    <ConfirmDialog open={!!tirar} onOpenChange={(o) => { if (!o) setTirar(null); }} title="Excluir atendimento?" description="Ele deixa de contar nos números da associação e do município. Não dá para desfazer." confirmLabel="Excluir" variant="destructive" onConfirm={() => { if (tirar) excluir.mutate(tirar); setTirar(null); }} />
  </div>;
}

function AssociacaoTela({ usarAntiga }: { usarAntiga: () => void }) {
  const { id = '' } = useParams(), [url] = useSearchParams(), local = useLocation(), nav = useNavigate(), { toast } = useToast(), { canDelete } = useAuth(), hoje = useHoje(), estado = local.state as { daLista?: boolean; daqui?: boolean } | null;
  const doc = useDocumentacao(hoje), cessoes = useCessoes(), ats = useAtendimentosDa(id), { data: lugares = [] } = useSettlements(), excluir = useExcluirAssociacao(), de = useRef<HTMLElement | null>(null);
  const [editando, setEditando] = useState(false), [apagando, setApagando] = useState(false), [anexo, setAnexo] = useState<{ item: ItemChecklist | null; documento: DocumentoAssociacao | null } | null>(null);
  const aba = ABAS.find((x) => x === url.get('aba')) ?? 'regularizacao', a = doc.associacoes.find((x) => x.id === id), r = doc.regularidades.get(id), voltar = () => nav('/associacoes');

  if (!doc.pronto) return doc.falhou ? <Falhou texto="Não foi possível carregar esta associação. Nada foi apagado." tentar={doc.tentar} /> : <div role="status" aria-label="Carregando a associação" className="space-y-4"><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>;
  if (!a || !r) return <div className="space-y-4"><Voltar onClick={voltar}>Associações</Voltar><Vazio>Esta associação não existe mais.</Vazio></div>;

  const ir = (x: Record<string, string | null>, troca: boolean, s?: object) => { const q = new URLSearchParams(url); Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); nav(`/associacoes/${id}${`${q}` && `?${q}`}`, { replace: troca, state: s ?? estado }); };
  const abrirDoc = (d: string, el: HTMLElement) => { de.current = el; ir({ doc: d }, false, { ...estado, daqui: true }); }, fecharDoc = () => { if (estado?.daqui) nav(-1); else ir({ doc: null }, true); };
  const pedido = url.get('doc'), situacao = r.itens.find((s) => s.item.id === pedido), meus = doc.documentos.filter((d) => d.associacao_id === id), avulsos = meus.filter((d) => !d.item_id || !r.itens.some((s) => s.item.id === d.item_id)), avulso = avulsos.find((d) => d.id === pedido);
  const lugar = (lugares as Nome[]).find((l) => l.id === a.settlement_id), com = cessoes.data?.filter((c) => c.associacao_id === id && !c.data_devolucao).length, m = statusVencimento(a.mandato_fim), ata = r.itens.find((s) => s.item.codigo === 'ata_diretoria');
  const resolver = [...r.pendencias, ...r.vencendo], resto = (c: string) => r.itens.filter((s) => s.item.categoria === c && !resolver.includes(s));
  const linha = (s: SituacaoItem) => <li key={s.item.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
    <Sinal s={s.status} /><button type="button" className="min-h-12 min-w-0 flex-[1_1_170px] text-left" onClick={(e) => abrirDoc(s.item.id, e.currentTarget)}><strong className="block break-words leading-tight">{s.item.nome}</strong><span className="block break-words text-[15px] text-foreground/75">{comoEsta(s)}{!s.item.obrigatorio && ', opcional'}</span><span className="ent-link !min-h-0">Ver<Seta /></span></button>
    {s.status !== 'ok' && s.status !== 'dispensado' && <span className="flex flex-wrap gap-2 max-[599px]:w-full max-[599px]:pl-12"><SiteOficial link={s.item.link_oficial} cnpj={a.cnpj} className={`${TECLA} !px-3`}>Abrir o site</SiteOficial>{s.item.obrigatorio ? <Button className="vivo-tecla h-12 px-4 text-base" aria-label={`Anexar ${s.item.nome}`} onClick={() => setAnexo({ item: s.item, documento: null })}>Anexar</Button> : <button type="button" className={TECLA} aria-label={`Anexar ${s.item.nome}`} onClick={() => setAnexo({ item: s.item, documento: null })}>Anexar</button>}</span>}</li>;
  const casas: [Aba, string, string][] = [['regularizacao', 'Documentos', `${r.obrigatoriosEmDia} de ${r.obrigatorios}`], ['maquinas', 'Máquinas', com === undefined ? '...' : String(com)], ['atendimentos', 'Atendimentos', ats.data ? fmtNum(ats.data.length) : '...'], ['produtores', 'Produtores', 'Ver'], ['dados', 'Dados', 'Ver']];

  return (
    <div className="ass sef space-y-4">
      <Voltar onClick={voltar}>Associações</Voltar>
      {doc.falhou && <Falhou texto="Não foi possível atualizar. Estes são os últimos dados carregados." tentar={doc.tentar} />}
      <header className="ass-cabeca rounded-2xl border-[1.5px] bg-card p-4 sm:p-5">
        <div className="flex items-center gap-3 sm:gap-4"><span className="ass-anel shrink-0"><AnelRegularidade percentual={r.percentual} regular={r.regular} tamanho={88} rotulo={false} /></span>
          <div className="min-w-0 flex-1"><h1 className="break-words text-[19px] font-bold leading-tight tracking-tight min-[380px]:text-[22px] sm:text-[26px]">{a.nome}</h1><p className="text-[15px] text-foreground/75">{[a.sigla, a.presidente_nome].filter(Boolean).join(' · ')}</p>{a.situacao !== 'ativa' && <SituacaoBadge situacao={a.situacao} className="mt-1 text-[14px]" />}</div>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 shrink-0 self-start bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => setEditando(true)}>Editar dados</DropdownMenuItem>{canDelete && <DropdownMenuItem className="min-h-11 text-[15px] text-destructive" onSelect={() => setApagando(true)}>Excluir associação</DropdownMenuItem>}<DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>
        <div className="mt-3.5 flex flex-wrap gap-2 [&>*]:flex-[1_1_auto] sm:[&>*]:flex-none">
          <Contato cheio tel={a.presidente_telefone ?? a.telefone} nome={a.presidente_nome ?? a.nome} />
          {a.cnpj && <button type="button" className={TECLA} onClick={() => { navigator.clipboard?.writeText(formatarCnpj(a.cnpj)).then(() => toast({ title: 'CNPJ copiado' }), () => toast({ title: 'Não foi possível copiar', description: formatarCnpj(a.cnpj) })); }}><Copy aria-hidden className="h-5 w-5" />Copiar CNPJ</button>}
          {a.email && <a className={TECLA} href={`mailto:${a.email}`}><Mail aria-hidden className="h-5 w-5" />E-mail</a>}
          {lugar && <button type="button" className={TECLA} onClick={() => nav(`/settlements?lugar=${lugar.id}`)}><MapPin aria-hidden className="h-5 w-5" />{lugar.name}</button>}
        </div>
      </header>
      {m.status !== 'ok' && m.dias !== null && a.situacao !== 'inativa' && <div className="sef-aviso flex flex-wrap items-center gap-3"><p className="flex-[1_1_220px]">Mandato da diretoria: {quandoVence(m.dias).toLowerCase()} ({dataBR(a.mandato_fim)})</p>{ata && <button type="button" className={TECLA} onClick={() => setAnexo({ item: ata.item, documento: null })}><Paperclip aria-hidden className="h-5 w-5" />Anexar nova ata</button>}<button type="button" className={TECLA} onClick={() => setEditando(true)}>Mudar a data</button></div>}
      <div role="group" aria-label="Partes da associação" className="ass-casas cinco">{casas.map(([k, n, v]) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => ir({ aba: k === 'regularizacao' ? null : k, doc: null }, true)}><b>{v}</b>{n}</button>)}</div>

      {aba === 'regularizacao' && <div>
        {resolver.length ? <section><Titulo>Para resolver ({resolver.length})</Titulo><ul className="ass-lst">{resolver.map(linha)}</ul></section> : <p className="ass-como"><strong className="block">Documentação completa</strong>O sistema avisa 30 dias antes de algum vencer.</p>}
        {CATEGORIAS_CHECKLIST.map((c) => { const l = resto(c.id); return l.length > 0 && <section key={c.id} className="mt-5"><Titulo>{c.rotulo}</Titulo><ul className="ass-lst">{l.map(linha)}</ul></section>; })}
        <section className="mt-5"><Titulo>Outros documentos</Titulo>{avulsos.length > 0 && <ul className="ass-lst mb-3">{avulsos.map((d) => { const v = statusVencimento(d.data_validade); return <li key={d.id}><button type="button" className="ass-ln" onClick={(e) => abrirDoc(d.id, e.currentTarget)}><Sinal s={v.status === 'vencido' ? 'vencido' : v.status === 'proximo' ? 'vencendo' : 'ok'} /><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{d.titulo}</strong><span className="text-[15px] text-foreground/75">{d.data_validade ? `Vale até ${dataBR(d.data_validade)}` : 'Sem prazo'}</span></span><span className="ent-link">Ver<Seta /></span></button></li>; })}</ul>}<button type="button" className={TECLA} onClick={() => setAnexo({ item: null, documento: null })}><Paperclip aria-hidden className="h-5 w-5" />Anexar outro documento</button></section></div>}
      {(aba === 'maquinas' || aba === 'atendimentos') && (!ats.data || !cessoes.data ? (ats.isError || cessoes.isError ? <Falhou texto="Não foi possível carregar esta parte." tentar={() => { void ats.refetch(); void cessoes.refetch(); }} /> : <Skeleton className="h-56 rounded-2xl" />) : aba === 'maquinas' ? <Maquinas a={a} cessoes={cessoes.data} ats={ats.data} hoje={hoje} /> : <Atendimentos a={a} ats={ats.data} cessoes={cessoes.data} hoje={hoje} />)}
      {aba === 'produtores' && <ProdutoresDaAssociacao associacaoId={id} />}
      {aba === 'dados' && <AcessoAoCaderno associacaoId={id} />}
      {aba === 'dados' && <section className="rounded-2xl border-[1.5px] bg-card p-4 sm:p-5"><Dados l={[['Presidente', a.presidente_nome ?? 'Falta informar'], ['Telefone', a.presidente_telefone ?? 'Falta informar'], ['Mandato', a.mandato_fim ? `${a.mandato_inicio ? `${dataBR(a.mandato_inicio)} a ` : 'Até '}${dataBR(a.mandato_fim)}` : 'Falta informar o fim'], ['Associados', a.numero_associados ?? 'Falta informar'], ['CNPJ', a.cnpj ? formatarCnpj(a.cnpj) : 'Falta informar'], ['Tipo', tipoAssociacao(a.tipo)], ['Assentamento', lugar?.name], ['Sede', a.endereco], ['Telefone da sede', a.telefone], ['E-mail', a.email], ['Fundação', a.data_fundacao && dataBR(a.data_fundacao)]]} />{a.observacoes && <p className="mt-3 whitespace-pre-wrap break-words border-t pt-3">{a.observacoes}</p>}<button type="button" className={`${TECLA} mt-4`} onClick={() => setEditando(true)}><Pencil aria-hidden className="h-5 w-5" />Editar dados</button></section>}

      {(situacao || avulso) && !anexo && <JanelaDocumento key={pedido} a={a} s={situacao} avulso={avulso} de={de.current} fechar={fecharDoc} anexar={() => setAnexo({ item: situacao!.item, documento: null })} editar={(d) => setAnexo({ item: situacao?.item ?? null, documento: d })} />}
      <DocumentoDialog aberto={!!anexo} associacaoId={id} itens={doc.itens} itemInicial={anexo?.item ?? null} documento={anexo?.documento ?? null} onClose={() => setAnexo(null)} />
      <AssociacaoFormDialog aberto={editando} associacao={a} existentes={doc.associacoes} onClose={() => setEditando(false)} />
      <ConfirmDialog open={apagando} onOpenChange={setApagando} title={`Excluir "${a.nome}"?`} description="O cadastro, os documentos, as cessões de máquinas e os atendimentos desta associação, e os produtores que ela cadastrou, serão apagados. Não dá para desfazer. Se ela só parou de funcionar, mude a situação para Inativa." confirmLabel="Excluir" variant="destructive" onConfirm={() => { excluir.mutateAsync(a).then(voltar, () => undefined); }} />
    </div>
  );
}

export default function AssociacaoPage() {
  const { antiga, trocar } = useVisual();
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><Antiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><AssociacaoTela usarAntiga={() => trocar(true)} /></AppLayout>;
}
