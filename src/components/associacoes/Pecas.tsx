import { useState, type CSSProperties, type ReactNode } from 'react';
import { AlertTriangle, Ban, CalendarClock, Check, ChevronRight, ExternalLink, MessageCircle, Minus, Phone, X } from 'lucide-react';
import { Colunas } from '@/components/sefaz/Pecas';
import { useToast } from '@/hooks/use-toast';
import { calcularMetricas, formatarCnpj, horasPorMes, paraLigar, siteOficial, type AtendimentoAssociacao, type StatusItem } from '@/lib/associacoes';
import { MESES } from '@/lib/sefaz';
import { openWhatsApp } from '@/lib/phone';
import { fmtNum } from './comum';
import { TECLA } from '@/components/entregas/Pecas';

const SINAIS: Record<StatusItem, typeof Check> = { ok: Check, vencendo: CalendarClock, vencido: X, pendente: Minus, sem_validade: AlertTriangle, dispensado: Ban };
export const Sinal = ({ s }: { s: StatusItem }) => { const I = SINAIS[s]; return <span className="ass-s" data-s={s} aria-hidden><I className="h-5 w-5" /></span>; };
export const Seta = () => <ChevronRight aria-hidden className="h-5 w-5 shrink-0" />;
export const Vazio = ({ children }: { children: ReactNode }) => <p className="rounded-2xl border-[1.5px] border-dashed p-6 text-center">{children}</p>;

/** Atalho para o site que emite o documento. Com o CNPJ, já deixa copiado para colar lá. */
export function SiteOficial({ link, cnpj, children, className = TECLA }: { link: string | null; cnpj?: string | null; children?: ReactNode; className?: string }) {
  const { toast } = useToast(), site = siteOficial(link);
  if (!site) return null;
  return (
    <a href={site} target="_blank" rel="noopener noreferrer" className={className} onClick={() => {
      // Copia sem segurar a abertura do site: o celular bloqueia a aba que abre depois de uma espera.
      if (cnpj) navigator.clipboard?.writeText(formatarCnpj(cnpj)).then(() => toast({ title: 'CNPJ copiado', description: 'É só colar no site.', className: '!pointer-events-auto' }), () => undefined);
    }}>{children ?? 'Abrir o site oficial'}<ExternalLink aria-hidden className="h-[18px] w-[18px] shrink-0" /></a>
  );
}

/** Falar com o presidente, direto daqui. */
export function Contato({ tel, nome, cheio }: { tel: string | null; nome: string; cheio?: boolean }) {
  const liga = paraLigar(tel);
  if (!liga || !tel) return null;
  const c = cheio ? TECLA : 'ass-ic';
  return <>
    <a href={liga} className={c} aria-label={`Ligar para ${nome}`}><Phone aria-hidden className="h-5 w-5" />{cheio && 'Ligar'}</a>
    <button type="button" className={c} aria-label={`WhatsApp de ${nome}`} onClick={() => openWhatsApp(tel)}><MessageCircle aria-hidden className="h-5 w-5" />{cheio && 'WhatsApp'}</button>
  </>;
}

/** Somas e horas de cada mês do ano, com o ano anterior ao lado. */
export function Uso({ lista, hoje, anos }: { lista: AtendimentoAssociacao[]; hoje: string; anos?: number[] }) {
  const atual = Number(hoje.slice(0, 4)), [ano, setAno] = useState(atual), doAno = lista.filter((a) => a.data_atendimento.startsWith(String(ano))), t = calcularMetricas(doAno).total, meses = horasPorMes(lista, ano), temAntes = meses.some((m) => m.antes);
  const [mes, setMes] = useState<string | undefined>(), m = meses.find((x) => String(x.mes) === mes);
  return (
    <div className="ass-meses space-y-4">
      {anos && anos.length > 1 && <select aria-label="Ano" className="sef-sel" value={ano} onChange={(e) => { setAno(Number(e.target.value)); setMes(undefined); }}>{anos.map((a) => <option key={a}>{a}</option>)}</select>}
      <dl className="ass-nums">{([['horas de máquina', `${fmtNum(t.horas)} h`], ['trabalhados', `${fmtNum(t.area)} ha`], [t.atendimentos === 1 ? 'atendimento' : 'atendimentos', fmtNum(t.atendimentos)], [t.produtores === 1 ? 'produtor' : 'produtores', fmtNum(t.produtores)], ['de combustível', `${fmtNum(t.combustivel)} L`]] as const).map(([n, v]) => <div key={n} className="flex flex-col-reverse justify-end"><dt className="text-[15px]">{n}</dt><dd>{v}</dd></div>)}</dl>
      <div><h3 className="mb-1 text-base font-bold">Horas por mês em {ano}</h3>
        <Colunas altura={90} escolhida={mes ?? ''} escolher={(x) => setMes((y) => (y === x ? undefined : x))} l={meses.map((x) => ({ id: String(x.mes), n: Math.round(x.n), antes: Math.round(x.antes), vazia: `${ano}-${String(x.mes).padStart(2, '0')}` > hoje.slice(0, 7), nome: MESES[x.mes - 1].slice(0, 3), descricao: `${MESES[x.mes - 1]}: ${fmtNum(x.n)} horas${x.antes ? `, ${fmtNum(x.antes)} no ano anterior` : ''}` }))} />
        {m && <p className="mt-2 font-semibold" aria-live="polite">{MESES[m.mes - 1]}: {fmtNum(m.n)} h{temAntes && `, contra ${fmtNum(m.antes)} h em ${ano - 1}`}</p>}
        {temAntes && <p className="mt-2 flex flex-wrap gap-x-5 text-[15px]"><span><i aria-hidden className="mr-2 inline-block h-3 w-3 rounded-[3px] bg-[#4f9a43]" />{ano}</span><span><i aria-hidden className="mr-2 inline-block h-3 w-3 rounded-[3px] bg-[#c9d3c6]" />{ano - 1}</span></p>}</div>
    </div>
  );
}
export const atraso = (i: number) => ({ '--i': Math.min(i, 12) }) as CSSProperties;
