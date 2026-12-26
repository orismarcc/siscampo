import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ChevronRight, ClipboardList, ExternalLink, FileDown, KeyRound, Loader2, MessageCircle, Pencil, Power, Trash2 } from 'lucide-react';
import { Linha } from '@/components/analises/Detalhes';
import { Casas, NumeroVivo } from '@/components/vivo';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useServicosDe, type Campo } from '@/hooks/useColaboradores';
import { useOperatorSettlements, useSettlements } from '@/hooks/useSupabaseData';
import { emAberto, idade, indicacoes, paraWhatsApp, servicosParados, type Grupo, type Indicador, type Pessoa } from '@/lib/colaboradores';
import { inteiro, quantia } from '@/lib/analises';
import { cn } from '@/lib/utils';
import { Etiqueta, FotoDaFicha, SITUACOES } from './Pecas';

export type Acao = 'editar' | 'senha' | 'situacao' | 'excluir';
export type Relatorio = 'feitos' | 'pendentes' | 'tudo' | 'ano';
const POUCOS = 8, CAMPO: Partial<Record<Grupo, Campo>> = { tecnico: 'responsible_technician_id', indica: 'indicado_por' };
const data = (v?: string | null) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '');
export const diaDoServico = (s: any) => data(s.status === 'completed' ? s.completed_at ?? s.scheduled_date : s.scheduled_date);

const TECLA = 'vivo-tecla inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card px-3 text-[15px] font-semibold disabled:opacity-50';
const Titulo = ({ children }: { children: ReactNode }) => <h3 className="mb-1.5 mt-5 text-[17px] font-bold">{children}</h3>;

/** Os atendimentos ligados a quem indicou ou ao responsável técnico. */
function Atendimentos({ campo, p }: { campo: Campo; p: Pessoa }) {
  const ir = useNavigate(), { data: l, isError, refetch } = useServicosDe(campo, p.id), [tudo, setTudo] = useState(false), [so, setSo] = useState<string | null>(null);
  const existem = useMemo(() => (Object.keys(SITUACOES) as (keyof typeof SITUACOES)[]).map((s) => ({ s, n: (l ?? []).filter((x) => x.status === s).length })).filter((x) => x.n), [l]);
  if (isError) return <p role="alert" className="py-3">Não foi possível carregar a lista. <button type="button" className="min-h-11 font-semibold underline" onClick={() => refetch()}>Tentar de novo</button></p>;
  if (!l) return <div role="status" aria-label="Carregando os atendimentos" className="space-y-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>;
  if (!l.length) return <p className="rounded-xl border-[1.5px] border-dashed p-4 text-foreground/75">{campo === 'indicado_por' ? 'Nenhuma indicação ainda. Ao cadastrar ou editar um atendimento, escolha o nome em "Indicado por".' : 'Nenhum atendimento com este responsável.'}</p>;
  const f = so ? l.filter((x) => x.status === so) : l, vistos = tudo || f.length <= POUCOS + 2 ? f : f.slice(0, POUCOS);
  return (
    <>
      {existem.length > 1 && <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">{existem.map(({ s, n }) => (
        <button key={s} type="button" aria-pressed={so === s} data-tom={SITUACOES[s].tom} onClick={() => setSo(so === s ? null : s)}
          className={cn('inline-flex min-h-11 items-center gap-2 rounded-xl border-[1.5px] px-3 text-[15px] transition-colors', so === s && 'border-[hsl(var(--c))] bg-[hsl(var(--c)/.12)] font-semibold')}><span className="col-ponto" aria-hidden />{SITUACOES[s].nome} {n}</button>))}</div>}
      <ul key={so ?? ''} className="col-surge overflow-hidden rounded-xl border-[1.5px]">{vistos.map((s, i) => (
        <li key={s.id} style={{ '--i': i } as React.CSSProperties} className="[&+li]:border-t-[1.5px]">
          <button type="button" onClick={() => ir(`/services?detail=${s.id}`)} className="flex min-h-[60px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors hover:bg-primary/5">
            <span className="min-w-0 flex-1"><span className="block break-words font-semibold leading-snug">{s.producers?.name ?? 'Produtor'}</span>
              <span className="block text-sm text-foreground/75">{[s.demand_types?.name, s.settlements?.name, diaDoServico(s)].filter(Boolean).join(', ')}</span></span>
            <Etiqueta tom={(SITUACOES as any)[s.status]?.tom ?? 'cinza'}>{(SITUACOES as any)[s.status]?.nome ?? s.status}</Etiqueta>
            <ChevronRight aria-hidden className="vivo-gesto gesto-anda hidden h-5 w-5 shrink-0 text-foreground/50 sm:block" />
          </button>
        </li>))}</ul>
      {vistos.length < f.length && <button type="button" onClick={() => setTudo(true)} className={cn(TECLA, 'mt-2 w-full')}>Ver todos os {f.length}</button>}
    </>
  );
}

function OndeAtende({ id }: { id: string }) {
  const { data: ids, isLoading } = useOperatorSettlements(id), { data: lugares = [] } = useSettlements();
  const nomes = ((ids ?? []) as string[]).map((x) => (lugares as any[]).find((s) => s.id === x)?.name).filter(Boolean) as string[];
  if (isLoading) return <Skeleton className="h-10 rounded-xl" />;
  return nomes.length ? <ul className="flex flex-wrap gap-2">{nomes.map((n) => <li key={n} className="rounded-lg border-[1.5px] px-2.5 py-1">{n}</li>)}</ul>
    : <p className="text-foreground/75">Nenhum assentamento ainda. Isso é escolhido em Atendimentos, no menu "…", em Operador do assentamento.</p>;
}

/** Tudo sobre uma pessoa: números, botões, dados e atendimentos. */
export function Ficha({ p, agir, relatorio, gerando }: { p: Pessoa; agir: (a: Acao, p: Pessoa) => void; relatorio: (r: Relatorio, p: Pessoa) => void; gerando: boolean }) {
  const { isFullAdmin, canDelete, isAssistente } = useAuth(), ir = useNavigate();
  const n = p.numeros, parados = servicosParados(p), i = p.grupo === 'indica' ? (p.original as Indicador) : null, zap = i ? paraWhatsApp(i.telefone) : '';
  const abertos = emAberto(n), total = indicacoes(n), campo = CAMPO[p.grupo], ano = new Date().getFullYear();
  const podeEditar = p.grupo !== 'motorista' && !(i && isAssistente), podeSituacao = p.grupo !== 'equipe' && !(i && isAssistente), podeExcluir = canDelete && ['operador', 'tecnico', 'indica'].includes(p.grupo) && !(i && total > 0);
  const relatorios: { r: Relatorio; nome: string; vazio: boolean }[] = p.grupo === 'operador'
    ? [{ r: 'feitos', nome: `Finalizados (${n?.feitos ?? 0})`, vazio: !n?.feitos }, { r: 'pendentes', nome: `Pendentes (${abertos})`, vazio: !abertos }]
    : [{ r: 'tudo', nome: 'Desde o começo', vazio: !total }, { r: 'ano', nome: `Só ${ano}`, vazio: !total }];
  const numeros: [string, string, string][] = n ? [['Finalizados', inteiro(n.feitos), 'verde'], ['Em execução', inteiro(n.execucao), 'azul'], ['Esperando', inteiro(n.esperando), 'ambar'],
    ...(p.grupo === 'operador' ? [['Horas', quantia(n.horas, 'h'), 'cinza'], ['Dias', inteiro(n.dias), 'cinza'], ['Lugares', inteiro(n.lugares), 'cinza']] as [string, string, string][]
      : n.cancelados ? [['Cancelados', inteiro(n.cancelados), 'cinza']] as [string, string, string][] : [])] : [];
  const dados: [string, ReactNode][] = ([['E-mail', p.email], [String(p.documento ?? '').replace(/\D/g, '').length > 11 ? 'CNPJ' : 'CPF', p.documento], ...(i ? [['Telefone', i.telefone], ['Nascimento', i.nascimento && `${data(i.nascimento)} (${idade(i.nascimento)} anos)`], ['Natural de', i.naturalidade]] : []),
    ...(p.grupo === 'motorista' ? [['Condutor na frota', p.original.condutor ?? 'Ainda não ligado']] : []), ...(n?.ultimo ? [['Último finalizado', data(n.ultimo)]] : [])] as [string, ReactNode][]).filter(([, v]) => v);

  return (
    <div>
      <div className="flex items-center gap-4">
        <FotoDaFicha p={p} />
        <div className="min-w-0"><h2 className="text-balance text-[22px] font-bold leading-tight tracking-tight">{p.nome}</h2><p className="mb-1.5 mt-0.5 text-foreground/75">{p.funcao}</p>
          {p.grupo !== 'equipe' && <Etiqueta tom={p.ativo ? 'verde' : 'cinza'}>{p.ativo ? 'Ativo' : 'Desativado'}</Etiqueta>}</div>
      </div>
      <div className="col-surge" key={p.chave}>
        {parados > 0 && (
          <div data-tom="ambar" className="mt-4 rounded-xl border-[1.5px] border-[hsl(var(--c)/.5)] bg-[hsl(var(--c)/.09)] p-3.5">
            <p className="flex gap-2 font-semibold"><AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />{parados === 1 ? '1 serviço ainda está' : `${inteiro(parados)} serviços ainda estão`} no nome desta pessoa.</p>
            <p className="mt-1">Abra os atendimentos e escolha outro operador.</p>
          </div>
        )}
        {numeros.length > 0 && <Casas className="mt-4 [&>*]:!flex-[1_1_104px]">{numeros.map(([nome, v, tom]) => (
          <p key={nome} data-tom={tom} className="px-3 py-2.5"><b className="block text-[23px] leading-tight tracking-tight"><NumeroVivo texto={v} /></b><span className="block text-sm leading-tight"><span className="col-ponto mr-1.5" aria-hidden />{nome}</span></p>))}</Casas>}

        <div className="mt-4 flex flex-wrap gap-2.5 [&>*]:flex-[1_1_42%]" style={{ '--i': 1 } as React.CSSProperties}>
          {(p.grupo === 'operador' || p.grupo === 'tecnico') && <button type="button" className={cn(TECLA, '!basis-full border-primary bg-primary text-primary-foreground')} onClick={() => ir(`/services?operador=${p.id}${abertos ? '' : '&tab=archived&ano=all'}`)}><ClipboardList aria-hidden className="h-5 w-5" />Ver atendimentos</button>}
          {podeEditar && <button type="button" className={TECLA} onClick={() => agir('editar', p)}><Pencil aria-hidden className="gesto-gira h-5 w-5" />Editar</button>}
          {n && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><button type="button" className={TECLA} disabled={gerando}>{gerando ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : <FileDown aria-hidden className="gesto-desce h-5 w-5" />}{gerando ? 'Gerando' : 'Relatório'}</button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">{relatorios.map((r) => <DropdownMenuItem key={r.r} disabled={r.vazio} className="min-h-11 text-[15px]" onSelect={() => relatorio(r.r, p)}>{r.nome}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>
          )}
          {zap && <a className={TECLA} href={`https://wa.me/${zap}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden className="h-5 w-5" />WhatsApp</a>}
          {isFullAdmin && (p.grupo === 'equipe' || p.grupo === 'operador') && <button type="button" className={TECLA} onClick={() => agir('senha', p)}><KeyRound aria-hidden className="gesto-gira h-5 w-5" />Nova senha</button>}
          {podeSituacao && <button type="button" className={TECLA} onClick={() => agir('situacao', p)}><Power aria-hidden className="h-5 w-5" />{p.ativo ? 'Desativar' : 'Ativar'}</button>}
          {podeExcluir && <button type="button" className={cn(TECLA, 'text-destructive')} onClick={() => agir('excluir', p)}><Trash2 aria-hidden className="h-5 w-5" />Excluir</button>}
        </div>

        {dados.length > 0 && <div style={{ '--i': 2 } as React.CSSProperties}><Titulo>Dados</Titulo><dl className="divide-y-[1.5px] rounded-xl border-[1.5px]">{dados.map(([k, v]) => <div key={k} className="flex flex-wrap gap-x-3 px-3.5 py-2.5"><dt className="w-32 shrink-0 text-foreground/75">{k}</dt><dd className="min-w-0 flex-1 break-words font-medium [overflow-wrap:anywhere]">{v}</dd></div>)}</dl></div>}
        {i?.biografia && <div style={{ '--i': 3 } as React.CSSProperties}><Titulo>Sobre</Titulo><Texto t={i.biografia} /></div>}
        {i?.link && <a href={i.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline"><ExternalLink aria-hidden className="h-4 w-4" />Página oficial</a>}
        {p.grupo === 'operador' && <div style={{ '--i': 3 } as React.CSSProperties}><Titulo>Onde atende</Titulo><OndeAtende id={p.id} /></div>}
        {!!n?.tipos.length && <div style={{ '--i': 4 } as React.CSSProperties}><Titulo>Serviços finalizados</Titulo><dl>{n.tipos.map((t) => <Linha key={t.nome} nome={t.nome}>{inteiro(t.total)}</Linha>)}</dl></div>}
        {campo && <div style={{ '--i': 5 } as React.CSSProperties}><Titulo>{i ? 'Indicações' : 'Atendimentos'}</Titulo><Atendimentos campo={campo} p={p} /></div>}
      </div>
    </div>
  );
}

function Texto({ t }: { t: string }) {
  const [tudo, setTudo] = useState(false), longo = t.length > 260;
  return <><p className="whitespace-pre-line leading-relaxed">{tudo || !longo ? t : `${t.slice(0, t.lastIndexOf(' ', 240))}…`}</p>{longo && <button type="button" onClick={() => setTudo(!tudo)} className="min-h-11 font-semibold text-primary underline">{tudo ? 'Ler menos' : 'Ler tudo'}</button>}</>;
}
