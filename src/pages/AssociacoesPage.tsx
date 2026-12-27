import { Suspense, useMemo, useState, type ComponentType } from 'react';
import { ChevronRight, Globe, MoreHorizontal, Plus, Search, Tractor } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import '@/components/analises/analises.css';
import '@/components/entregas/entregas.css';
import '@/components/sefaz/sefaz.css';
import '@/components/associacoes/associacoes.css';
import { AssociacaoFormDialog } from '@/components/associacoes/AssociacaoFormDialog';
import { ChecklistPadrao } from '@/components/associacoes/ChecklistPadrao';
import { AnelRegularidade, SituacaoBadge, fmtNum } from '@/components/associacoes/comum';
import { Contato, Seta, Sinal, SiteOficial, Uso, Vazio, atraso } from '@/components/associacoes/Pecas';
import { Falhou, TECLA, Voltar } from '@/components/entregas/Pecas';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Destaque, DestaqueNumero } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useCessoes, useUsoDasMaquinas } from '@/hooks/useAssociacoes';
import { useHoje } from '@/hooks/useHoje';
import { useSettlements } from '@/hooks/useSupabaseData';
import { useDocumentacao, useVisual } from '@/hooks/useTelaAssociacoes';
import { FAIXAS, avisosDe, calcularMetricas, faixaDe, quandoVence, siteOficial, soDigitos } from '@/lib/associacoes';
import { quantos } from '@/lib/sefaz';
import { telaSobDemanda } from '@/lib/telas';
import { normalizeText } from '@/lib/text';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Antiga = telaSobDemanda(() => import('@/pages/AssociacoesAntiga') as any) as unknown as ComponentType<{ usarNova: () => void }>;
const PARTE = 60, TRES = 3;

function Associacoes({ usarAntiga }: { usarAntiga: () => void }) {
  const [url, setUrl] = useSearchParams(), nav = useNavigate(), { isFullAdmin } = useAuth(), hoje = useHoje(), ano = Number(hoje.slice(0, 4));
  const doc = useDocumentacao(hoje), { associacoes, itens, regularidades } = doc, cessoes = useCessoes(), uso = useUsoDasMaquinas(ano), { data: lugares = [] } = useSettlements();
  const [busca, setBusca] = useState(''), [nova, setNova] = useState(false), [todos, setTodos] = useState(false), [limite, setLimite] = useState(PARTE);
  const pedidos = url.get('aba') === 'checklist', so = url.get('so'), ir = (x: Record<string, string | null>, troca = true) => setUrl((p) => { const q = new URLSearchParams(p); Object.entries(x).forEach(([k, v]) => (v ? q.set(k, v) : q.delete(k))); return q; }, { replace: troca });
  const abrir = (id: string, resto = '') => nav(`/associacoes/${id}${resto}`, { state: { daLista: true } });

  const ativas = associacoes.filter((a) => a.situacao !== 'inativa'), paradas = associacoes.length - ativas.length, faixa = (id: string) => faixaDe(regularidades.get(id)!);
  const partes = doc.pronto ? FAIXAS.map((f) => ({ ...f, n: ativas.filter((a) => faixa(a.id) === f.id).length })) : [];
  const avisos = useMemo(() => avisosDe(doc.associacoes, doc.itens, doc.documentos, doc.dispensas), [doc.associacoes, doc.itens, doc.documentos, doc.dispensas, hoje]); // eslint-disable-line react-hooks/exhaustive-deps
  const vencidos = avisos.filter((a) => a.dias < 0).length, lugar = (id: string | null) => (lugares as { id: string; name: string }[]).find((l) => l.id === id)?.name;
  const t = normalizeText(busca), digitos = soDigitos(busca);
  const vistas = !doc.pronto ? [] : associacoes.filter((a) => (so === 'parada' ? a.situacao === 'inativa' : !FAIXAS.some((f) => f.id === so) || (a.situacao !== 'inativa' && faixa(a.id) === so))
    && (!t || [a.nome, a.sigla, a.presidente_nome, lugar(a.settlement_id)].some((x) => normalizeText(x ?? '').includes(t)) || (digitos.length >= 3 && !/[a-z]/i.test(busca) && (a.cnpj ?? '').includes(digitos))))
    .sort((a, b) => Number(a.situacao === 'inativa') - Number(b.situacao === 'inativa') || regularidades.get(b.id)!.percentual - regularidades.get(a.id)!.percentual || a.nome.localeCompare(b.nome));
  const sites = [...itens].filter((i) => i.ativo && siteOficial(i.link_oficial)).sort((a, b) => a.ordem - b.ordem), ranking = calcularMetricas((uso.data ?? []).filter((x) => x.data_atendimento.startsWith(String(ano)))).porAssociacao.filter((x) => associacoes.some((a) => a.id === x.chave)).slice(0, 8);
  const novaBotao = <Button className="vivo-tecla h-12 px-4 text-base" disabled={!doc.pronto} onClick={() => setNova(true)}><Plus aria-hidden className="mr-1.5 h-5 w-5" />Nova<span className="max-[479px]:sr-only">&nbsp;associação</span></Button>;
  const semNada = doc.pronto && ativas.length > 0 && doc.documentos.length === 0;

  if (pedidos) return (
    <div className="ass space-y-4"><Voltar onClick={() => ir({ aba: null })}>Associações</Voltar>
      <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">Documentos pedidos</h1>
      {doc.falhou && !doc.pronto ? <Falhou texto="Não foi possível carregar a lista de documentos." tentar={doc.tentar} /> : !doc.pronto ? <Skeleton className="h-64 rounded-2xl" /> : <ChecklistPadrao itens={itens} podeEditar={isFullAdmin} />}
    </div>);

  return (
    <div className="ass sef space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 text-2xl font-bold tracking-tight sm:text-[28px]">Associações</h1>{novaBotao}
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Mais opções"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={() => ir({ aba: 'checklist' }, false)}>Documentos pedidos</DropdownMenuItem><DropdownMenuItem className="min-h-11 text-[15px]" onSelect={usarAntiga}>Usar a tela antiga</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </header>
      {doc.falhou && <Falhou texto={doc.pronto ? 'Não foi possível atualizar. Estes são os últimos dados carregados.' : 'Não foi possível carregar as associações. Nada foi apagado.'} tentar={doc.tentar} />}
      {!doc.pronto ? !doc.falhou && <div role="status" aria-label="Carregando as associações" className="space-y-4"><Skeleton className="h-52 rounded-2xl" /><Skeleton className="h-64 rounded-2xl" /></div>
        : !associacoes.length ? <Vazio><span className="block text-lg font-bold">Nenhuma associação cadastrada ainda</span>Só o nome é obrigatório. Os documentos vêm depois.</Vazio> : <>
          <Destaque valor={partes.map((p) => p.n).join()} className="pb-4">
            <div className="ass-topo">
              <div><h2 className="text-lg font-bold">Com toda a documentação em dia</h2><DestaqueNumero texto={String(partes[0].n)} legenda={`de ${quantos(ativas.length, 'associação', 'associações')}`} />
                <div aria-hidden className="ass-barra">{partes.filter((p) => p.n).map((p) => <i key={p.id} style={{ flex: `${p.n} 1 0`, '--k': p.cor } as React.CSSProperties} />)}</div></div>
              <ul className="ass-leg">{[...partes, ...(paradas ? [{ id: 'parada', nome: 'Inativas', cor: '#8a95a3', n: paradas }] : [])].map((p) => <li key={p.id}><button type="button" aria-pressed={so === p.id} onClick={() => ir({ so: so === p.id ? null : p.id })}><i aria-hidden style={{ '--k': p.cor } as React.CSSProperties} />{p.nome}<b>{p.n}</b><span className="ent-link !min-h-0" aria-hidden>{so === p.id ? 'Tirar' : 'Ver'}<Seta /></span></button></li>)}</ul>
            </div>
          </Destaque>

          {semNada && <div className="sef-aviso"><p className="font-bold">Nenhum documento foi anexado ainda</p><p className="font-normal">Toque no documento que falta, no pé de cada cartão, para começar.</p></div>}
          {avisos.length > 0 && <section aria-labelledby="olhar"><h2 id="olhar" className="mb-2.5 text-[19px] font-bold tracking-tight">Olhar primeiro: {[vencidos && quantos(vencidos, 'vencido', 'vencidos'), avisos.length > vencidos && `${avisos.length - vencidos} vencendo`].filter(Boolean).join(' e ')}</h2>
            <ul className="ass-lst">{avisos.slice(0, todos ? 50 : TRES).map((a) => <li key={a.chave}><button type="button" className="ass-ln" onClick={() => abrir(a.associacao.id, a.doc ? `?doc=${a.doc}` : '?aba=dados')}><Sinal s={a.dias < 0 ? 'vencido' : 'vencendo'} /><span className="min-w-0 flex-1"><strong className="block break-words leading-tight">{a.titulo}</strong><span className="block break-words text-[15px] text-foreground/75">{a.associacao.nome}</span><span className="text-[15px]">{quandoVence(a.dias)}</span></span><span className="ent-link">Resolver<Seta /></span></button></li>)}
              {avisos.length > TRES && <li><button type="button" className="ent-link w-full justify-center !min-h-[52px]" onClick={() => setTodos((x) => !x)}>{todos ? 'Mostrar menos' : `Ver os ${avisos.length} avisos`}</button></li>}</ul></section>}

          <section aria-label="Associações" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2"><div className="relative min-w-0 flex-[1_1_240px]"><Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-foreground/60" /><Input type="search" autoComplete="off" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(PARTE); }} aria-label="Buscar associação" placeholder="Nome, sigla ou presidente" className="h-12 rounded-xl border-[1.5px] bg-card pl-12 text-base" /></div>
              {so && <button type="button" className={TECLA} onClick={() => ir({ so: null })}>Mostrar todas</button>}</div>
            {(busca || so) && <p aria-live="polite" className="font-semibold">{quantos(vistas.length, 'associação encontrada', 'associações encontradas')}</p>}
            {vistas.length === 0 ? <Vazio>Nenhuma associação encontrada.</Vazio> : <ul className="ass-cartoes">{vistas.slice(0, limite).map((a, i) => {
              const r = regularidades.get(a.id)!, falta = r.pendencias[0], maq = (cessoes.data ?? []).filter((c) => c.associacao_id === a.id && !c.data_devolucao).length;
              return <li key={a.id} className="ass-cartao" style={atraso(i)}>
                <button type="button" className="ass-abre" onClick={() => abrir(a.id)}>
                  <span className="min-w-0"><strong className="block break-words text-lg leading-tight">{a.nome}</strong><span className="block text-[15px] text-foreground/75">{[a.sigla, lugar(a.settlement_id)].filter(Boolean).join(' · ')}</span></span>
                  <span className="ass-anel"><AnelRegularidade percentual={r.percentual} regular={r.regular} tamanho={72} rotulo={false} /></span>
                  <span className="col-span-2 mt-1.5 text-[15px]">{a.situacao !== 'ativa' && <SituacaoBadge situacao={a.situacao} className="mb-1 mr-2 text-[14px]" />}{r.obrigatoriosEmDia} de {r.obrigatorios} documentos em dia<span className="block text-foreground/75">{[a.presidente_nome, maq && quantos(maq, 'máquina cedida', 'máquinas cedidas')].filter(Boolean).join(' · ') || 'Presidente não informado'}</span></span>
                </button>
                <div className="ass-pe">{falta ? <button type="button" className="ent-link flex-1" aria-label={`Falta ${falta.item.nome}, ${a.nome}`} onClick={() => abrir(a.id, `?doc=${falta.item.id}`)}><span className="min-w-0"><span className="block text-[15px] font-normal text-foreground">{falta.status === 'vencido' ? 'Venceu' : 'Falta'}{r.pendencias.length > 1 && ` este e mais ${r.pendencias.length - 1}`}</span><span className="line-clamp-2 break-words">{falta.item.nome}</span></span><Seta /></button> : <button type="button" className="ent-link flex-1" aria-label={`Abrir ${a.nome}`} onClick={() => abrir(a.id)}>Abrir<Seta /></button>}
                  <Contato tel={a.presidente_telefone ?? a.telefone} nome={a.presidente_nome ?? a.nome} /></div>
              </li>; })}</ul>}
            {vistas.length > limite && <button type="button" className={`${TECLA} w-full sm:w-auto`} onClick={() => setLimite((n) => n + PARTE)}>Mostrar mais (faltam {vistas.length - limite})</button>}
          </section>

          {sites.length > 0 && <Bloco icone={Globe} titulo="Sites oficiais" legenda="Direto na página que emite cada documento."><ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{sites.map((i) => <li key={i.id} className="flex"><SiteOficial link={i.link_oficial} className={`${TECLA} w-full !justify-between py-2 text-left leading-tight`}><span className="min-w-0 break-words">{i.nome}</span></SiteOficial></li>)}</ul></Bloco>}
          <Bloco icone={Tractor} titulo="Uso das máquinas pelas associações" legenda={cessoes.data ? `${quantos(cessoes.data.filter((c) => !c.data_devolucao).length, 'máquina cedida', 'máquinas cedidas')} agora.` : undefined}>
            {uso.isError && !uso.data ? <Falhou texto="Não foi possível carregar os atendimentos." tentar={() => void uso.refetch()} /> : !uso.data ? <Skeleton className="h-48 rounded-xl" /> : !uso.data.length ? <p>Nenhum atendimento registrado ainda. Abra uma associação e toque em Atendimentos.</p> : <div className="grid gap-6 lg:grid-cols-[3fr_2fr]"><Uso lista={uso.data} hoje={hoje} />
              {ranking.length > 0 && <div><h3 className="mb-1 text-base font-bold">Quem mais usou em {ano}</h3><ul className="ass-rk">{ranking.map((x) => <li key={x.chave}><button type="button" onClick={() => abrir(x.chave, '?aba=atendimentos')}><span className="min-w-0 break-words">{associacoes.find((a) => a.id === x.chave)!.nome}</span><b className="inline-flex items-center gap-1 tabular-nums">{fmtNum(x.horas)} h<ChevronRight aria-hidden className="h-4 w-4" /></b><i aria-hidden style={{ '--w': `${(x.horas / Math.max(ranking[0].horas, 0.1)) * 100}%` } as React.CSSProperties} /></button></li>)}</ul></div>}</div>}
          </Bloco>
        </>}
      <AssociacaoFormDialog aberto={nova} associacao={null} existentes={associacoes} onClose={() => setNova(false)} onSalva={(a) => abrir(a.id)} />
    </div>
  );
}

export default function AssociacoesPage() {
  const { antiga, trocar } = useVisual();
  if (antiga) return <Suspense fallback={<AppLayout><Skeleton className="h-64" /></AppLayout>}><Antiga usarNova={() => trocar(false)} /></Suspense>;
  return <AppLayout><Associacoes usarAntiga={() => trocar(true)} /></AppLayout>;
}
