import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Search } from 'lucide-react';
import { Linha } from '@/components/analises/Detalhes';
import { Janela } from '@/components/analises/Janela';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useSemData } from '@/hooks/useCalendario';
import { useUpdateService } from '@/hooks/useSupabaseData';
import { NOMES, chaveDoDia, esperaCerta, lerDia, quemFaz, type Tipo } from '@/lib/calendario';
import { jaPagou } from '@/lib/damUtils';
import { dataCurta } from '@/lib/dams';
import { diasDeEspera } from '@/lib/espera';
import { cn } from '@/lib/utils';

export const porExtenso = (dia: string) => lerDia(dia).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
const semAcento = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const TOM: Record<Tipo, string> = {
  feito: 'bg-success/15 text-green-900 dark:text-green-300', execucao: 'bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200',
  marcado: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200', novo: 'bg-muted text-foreground/80',
};
const SITUACAO: Record<string, string> = { pending: 'Esperando', proximo: 'Próximo da fila', in_progress: 'Em execução', completed: 'Finalizado', cancelled: 'Cancelado' };
export const Etiqueta = ({ tipo, passou }: { tipo: Tipo; passou?: boolean }) => <span className={cn('inline-block shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-sm font-semibold', passou ? 'bg-amber-200/70 text-amber-950 dark:bg-amber-500/20 dark:text-amber-200' : TOM[tipo])}>{passou ? 'Não foi feito' : NOMES[tipo].um}</span>;

/** O atendimento tocado: o essencial, o caminho para a ficha e, se está marcado, a data. */
export function JanelaAtendimento({ aberta, fechar, de, servico: s, tipo }: { aberta: boolean; fechar: () => void; de?: HTMLElement | null; servico: any; tipo: Tipo }) {
  const hoje = chaveDoDia(new Date()), atual = s.appointment_date?.slice(0, 10) ?? '', passou = tipo === 'marcado' && atual < hoje;
  const [dia, setDia] = useState(atual), gravar = useUpdateService();
  const salvar = (appointment_date: string | null) => gravar.mutate({ id: s.id, appointment_date }, { onSuccess: fechar });
  const mudou = dia !== atual && dia >= hoje;
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={s.producers?.name ?? 'Produtor'} pe={<>
      <Button asChild className="vivo-tecla text-base"><Link to={`/services?detail=${s.id}`}>Abrir o atendimento</Link></Button>
      {tipo === 'marcado' && <Button variant="outline" className="vivo-tecla text-base" disabled={gravar.isPending} onClick={() => salvar(null)}>Tirar a data</Button>}
    </>}>
      <Etiqueta tipo={tipo} passou={passou} />
      <dl className="mt-3">
        <Linha nome="Serviço"><span className="whitespace-normal">{s.demand_types?.name ?? '-'}</span></Linha>
        <Linha nome="Assentamento"><span className="whitespace-normal">{s.settlements?.name ?? '-'}</span></Linha>
        <Linha nome={tipo === 'feito' ? 'Quem fez' : 'Quem faz'}><span className="whitespace-normal">{quemFaz(s) ?? 'Ninguém definido'}</span></Linha>
        {tipo === 'feito' && <Linha nome="Finalizado em">{dataCurta(chaveDoDia(new Date(s.completed_at)))}</Linha>}
        {tipo === 'feito' && Number(s.worked_hours) > 0 && <Linha nome="Horas">{Number(s.worked_hours).toLocaleString('pt-BR')} h</Linha>}
        {tipo === 'execucao' && s.started_at && <Linha nome="Começou em">{dataCurta(chaveDoDia(new Date(s.started_at)))}</Linha>}
        <Linha nome="Pedido feito em">{dataCurta(s.scheduled_date)}</Linha>
        {tipo === 'novo' && <Linha nome="Como está agora">{SITUACAO[s.status] ?? s.status}</Linha>}
        {(tipo === 'marcado' || tipo === 'novo') && <Linha nome="Pagamento">{jaPagou(s) ? 'Pago' : 'Ainda não pagou'}</Linha>}
      </dl>
      {tipo === 'marcado' && (
        <div className="mt-4 rounded-xl border-[1.5px] p-3.5">
          <label className="block font-semibold" htmlFor="cal-novo-dia">Marcado para</label>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <Input id="cal-novo-dia" type="date" min={hoje} value={dia} onChange={(e) => setDia(e.target.value)} className="h-12 flex-[1_1_170px] text-base" />
            {mudou && <Button className="vivo-tecla h-12 flex-[1_1_170px] text-base" disabled={gravar.isPending} onClick={() => salvar(dia)}>{gravar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Mudar para {dataCurta(dia, false)}</Button>}
          </div>
        </div>
      )}
    </Janela>
  );
}

const PRIMEIROS = 30;
const espera = (s: any) => { const d = esperaCerta(diasDeEspera(s)); return d === null ? 'Pagou (confira a data do pagamento)' : `Pagou e espera há ${d} ${d === 1 ? 'dia' : 'dias'}`; };
const ordem = (s: any) => esperaCerta(diasDeEspera(s)) ?? -1;
/** Escolher quem será atendido no dia: quem já pagou vem primeiro, do que espera há mais tempo. */
export function JanelaMarcar({ aberta, fechar, de, dia }: { aberta: boolean; fechar: () => void; de?: HTMLElement | null; dia: string }) {
  const { data, isError, refetch } = useSemData(aberta), gravar = useUpdateService();
  const [busca, setBusca] = useState(''), [escolhido, setEscolhido] = useState<string | null>(null), [quantos, setQuantos] = useState(PRIMEIROS);
  const lista = useMemo(() => {
    const t = semAcento(busca.trim());
    return (data ?? []).filter((s) => !t || semAcento(`${s.producers?.name ?? ''} ${s.demand_types?.name ?? ''} ${s.settlements?.name ?? ''}`).includes(t))
      .sort((a, b) => Number(jaPagou(b)) - Number(jaPagou(a)) || ordem(b) - ordem(a));
  }, [data, busca]);
  const s = data?.find((x) => x.id === escolhido);
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={`Marcar para ${porExtenso(dia)}`} pe={
      <Button className="vivo-tecla text-base" disabled={!s || gravar.isPending} onClick={() => gravar.mutate({ id: s!.id, appointment_date: dia }, { onSuccess: fechar })}>
        {gravar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}<span className="truncate">{s ? `Marcar ${s.producers?.name ?? 'produtor'}` : 'Escolha um atendimento'}</span>
      </Button>}>
      <div className="sticky top-0 z-10 bg-card pb-3">
        <span className="relative block"><Search className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-foreground/60" aria-hidden />
          <Input value={busca} onChange={(e) => { setBusca(e.target.value); setQuantos(PRIMEIROS); }} aria-label="Buscar produtor, serviço ou assentamento" placeholder="Produtor, serviço ou lugar" className="h-12 pl-11 text-base" /></span>
      </div>
      {isError ? <div role="alert" className="py-6 text-center"><p className="font-semibold">Não foi possível carregar a lista.</p><Button variant="outline" className="mt-3" onClick={() => refetch()}>Tentar de novo</Button></div>
        : !data ? <div role="status" aria-label="Carregando" className="space-y-2">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div>
        : !lista.length ? <p className="py-6 text-center text-foreground/75">{busca ? 'Ninguém encontrado com essa busca.' : 'Todos os atendimentos em aberto já têm data.'}</p>
        : <ul className="grid gap-2" role="radiogroup" aria-label="Atendimentos sem data">{lista.slice(0, quantos).map((x, i) => (
          <li key={x.id} className="vivo-entra" style={{ '--i': Math.min(i, 5) } as React.CSSProperties}>
            <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3.5 py-2 transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/5">
              <input type="radio" name="cal-marcar" checked={escolhido === x.id} onChange={() => setEscolhido(x.id)} className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">{x.producers?.name ?? 'Produtor'}</span>
                <span className="block text-sm text-foreground/75">{[x.demand_types?.name, x.settlements?.name, quemFaz(x) ?? 'sem operador'].filter(Boolean).join(', ')}</span>
                <span className="block text-sm text-foreground/75">{jaPagou(x) ? espera(x) : 'Ainda não pagou'}{x.appointment_date ? `. Estava marcado para ${dataCurta(x.appointment_date, false)}` : ''}</span></span>
            </label>
          </li>))}</ul>}
      {lista.length > quantos && <button type="button" onClick={() => setQuantos((n) => n + PRIMEIROS)} className="vivo-tecla mt-3 min-h-11 w-full rounded-xl border-[1.5px] font-semibold">Mostrar mais {Math.min(PRIMEIROS, lista.length - quantos)} de {lista.length - quantos}</button>}
    </Janela>
  );
}
