import { useEffect, useState } from 'react';
import { Check, Clock, Loader2, MapPin, Phone, Tractor } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { LugarDeCostume } from './LugarDeCostume';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { StatusMenu } from '@/components/StatusMenu';
import { jaPagou, pagoNoPosto } from '@/lib/damUtils';
import { cn } from '@/lib/utils';
import { diasDeEspera, type OperadorSugerido } from '@/lib/espera';

const dia = (d?: string | null) => (d ? format(new Date(`${d.substring(0, 10)}T12:00:00`), 'dd/MM/yyyy') : '');

export interface AcoesAtendimento {
  onEditar: () => void;
  onFinalizar: () => void;
  onCancelar: () => void;
  onVerFicha: () => void;
  onSituacao: (status: string) => void;
  /** Põe na fila do operador (e, se pedido, inclui o assentamento nos lugares dele); a máquina dele vai junto quando dá para saber qual é. */
  onPorNaFila: (operadorId: string, passarAAtender: boolean) => Promise<unknown>;
  onComunicado?: () => void;
  /** Abre a janela de pagamento. Sem ela (Coordenador), o pagamento é informado em Editar. */
  onPagamento?: () => void;
}

/** O essencial de um atendimento e a próxima ação dele. */
export function FichaRapida({ servico: s, nome, telefone, lugar, assentamento, detalheLugar, operadores, operadorAtivo, precisaOperador, maquinaDe, acoes }: {
  servico: any; nome: string; telefone?: string; lugar: string; assentamento?: string; detalheLugar?: string;
  operadores: OperadorSugerido[]; operadorAtivo: boolean; precisaOperador: boolean;
  maquinaDe: (operadorId: string) => string | null; acoes: AcoesAtendimento;
}) {
  const aberto = s.status !== 'completed' && s.status !== 'cancelled';
  const naFila = operadorAtivo && (s.status === 'proximo' || s.status === 'in_progress');
  const escolhe = aberto && !naFila && precisaOperador && jaPagou(s);
  const [escolhido, setEscolhido] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [sempre, setSempre] = useState(false);
  // Já vem marcado: o operador atual, se estiver ativo; senão, quem faz o serviço e atende o lugar.
  const sugestao = operadorAtivo ? s.operator_id : operadores.find((o) => o.fazTipo && o.atendeLocal)?.id ?? '';
  useEffect(() => { setEscolhido(''); setSempre(false); }, [s.id]);
  const operador = operadores.find((o) => o.id === (escolhido || sugestao));
  const cartoes = operadores.filter((o) => o.fazTipo).slice(0, 4);
  const dias = diasDeEspera(s);
  const maquina = operador && maquinaDe(operador.id);

  const porNaFila = async () => {
    if (!operador || salvando) return;
    setSalvando(true);
    try { await acoes.onPorNaFila(operador.id, sempre && !operador.atendeLocal); } catch { /* o aviso de erro já apareceu */ } finally { setSalvando(false); }
  };

  return (
    <div key={s.id} className="flex min-h-full flex-col animate-in fade-in-0 slide-in-from-right-2 duration-200 motion-reduce:animate-none">
      <div className="flex flex-wrap items-center gap-2">
        {s.dam_paid && (
          <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-1 text-sm font-semibold text-green-800 dark:text-green-300">
            <Check className="h-4 w-4" aria-hidden /> DAM paga{s.dam_paid_at ? ` em ${dia(s.dam_paid_at)}` : ''}
          </span>
        )}
        {pagoNoPosto(s) && !s.dam_paid && (
          <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-1 text-sm font-semibold text-green-800 dark:text-green-300">
            <Check className="h-4 w-4" aria-hidden /> Pago no posto{s.posto_pago_em ? ` em ${dia(s.posto_pago_em)}` : ''}
          </span>
        )}
        <StatusMenu status={s.status} onChange={acoes.onSituacao} onFinalize={acoes.onFinalizar} onCancel={acoes.onCancelar} />
      </div>
      <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight">{nome}</h2>
      <p className="text-muted-foreground">
        {[s.demand_types?.name, Number(s.worked_hours) > 0 && `${Number(s.worked_hours).toLocaleString('pt-BR')} horas`, s.purpose].filter(Boolean).join(' · ')}
      </p>
      <dl className="mt-4 space-y-3 text-[15px]">
        <div className="flex gap-3"><dt><MapPin className="h-5 w-5 text-primary" aria-label="Lugar" /></dt>
          <dd>{lugar}{detalheLugar && <span className="block text-sm text-muted-foreground">{detalheLugar}</span>}</dd></div>
        {telefone && <div className="flex gap-3"><dt><Phone className="h-5 w-5 text-primary" aria-label="Telefone" /></dt>
          <dd><a href={`tel:${telefone.replace(/\D/g, '')}`} className="underline-offset-4 hover:underline">{telefone}</a></dd></div>}
        <div className="flex gap-3"><dt><Clock className="h-5 w-5 text-primary" aria-label="Datas" /></dt>
          <dd>Pediu em {dia(s.scheduled_date)}
            {aberto && <span className="block text-sm text-muted-foreground">{jaPagou(s) ? 'Pagou e espera' : 'Espera'} há {dias} {dias === 1 ? 'dia' : 'dias'}</span>}
            {s.completed_at && <span className="block text-sm text-muted-foreground">Finalizado em {dia(s.completed_at)}</span>}</dd></div>
        {s.operador?.name && !escolhe && <div className="flex gap-3"><dt><Tractor className="h-5 w-5 text-primary" aria-label="Operador" /></dt><dd>{s.operador.name}</dd></div>}
      </dl>

      {escolhe && (
        <div className="mt-5 rounded-xl bg-amber-100/70 p-4 dark:bg-amber-500/10">
          <p className="font-semibold">{operadorAtivo ? 'Operador' : s.operator_id ? 'O operador foi desativado. Escolha outro' : 'Falta escolher o operador'}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {cartoes.map((o) => (
              <button key={o.id} type="button" aria-pressed={operador?.id === o.id} onClick={() => { setEscolhido(o.id); setSempre(false); }}
                className={cn('min-h-[56px] rounded-lg border-2 bg-card px-3 py-2 text-left transition-colors active:scale-[.98]',
                  operador?.id === o.id ? 'border-primary' : 'border-transparent hover:border-primary/40')}>
                <span className="block font-semibold leading-tight">{o.nome}</span>
                <span className={cn('mt-0.5 block text-[13px]', o.atendeLocal ? 'font-medium text-primary' : 'text-muted-foreground')}>{o.atendeLocal ? 'Atende aqui' : 'De outro lugar'}</span>
                <span className="block text-[13px] text-muted-foreground">{o.naFila === 0 ? 'Fila vazia' : `${o.naFila} na fila`}</span>
              </button>
            ))}
          </div>
          {!cartoes.length && <p className="mt-1 text-sm">Nenhum operador ativo faz este serviço no cadastro de Colaboradores.</p>}
          {operadores.length > cartoes.length && (
            <Select value={operador && !cartoes.some((c) => c.id === operador.id) ? operador.id : ''} onValueChange={(v) => { setEscolhido(v); setSempre(false); }}>
              <SelectTrigger className="mt-2 bg-card" aria-label="Escolher outro operador"><SelectValue placeholder="Outro operador" /></SelectTrigger>
              <SelectContent>
                {operadores.filter((o) => !cartoes.some((c) => c.id === o.id)).map((o) => (
                  <SelectItem key={o.id} value={o.id}>{o.nome}{o.fazTipo ? '' : ' (faz outro serviço)'}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {operador && !operador.atendeLocal && s.settlement_id && (
            <LugarDeCostume className="mt-3 bg-card" assentamento={assentamento} sempre={sempre} mudar={setSempre} />
          )}
          {maquina && <p className="mt-2 text-sm text-muted-foreground">Máquina: {maquina}</p>}
        </div>
      )}

      <div className="sticky bottom-0 z-10 mt-auto space-y-1 bg-card pb-1 pt-4">
        {escolhe ? (
          <Button size="lg" className="h-auto min-h-12 w-full whitespace-normal text-base" disabled={!operador || salvando} onClick={porNaFila}>
            {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {operador ? `Pôr na fila de ${operador.nome}` : 'Escolha um operador'}
          </Button>
        ) : aberto && (naFila || jaPagou(s)) ? (
          <Button size="lg" className="h-12 w-full text-base" onClick={acoes.onFinalizar}>Finalizar</Button>
        ) : aberto && (s.dam_issued || s.comunicado_emitido) ? (
          <Button size="lg" className="h-12 w-full text-base" onClick={acoes.onPagamento ?? acoes.onEditar}>Registrar pagamento</Button>
        ) : aberto && acoes.onComunicado ? (
          <Button size="lg" className="h-12 w-full text-base" onClick={acoes.onComunicado}>Comunicado da DAM</Button>
        ) : null}
        <div className="flex flex-wrap justify-between gap-x-2">
          <Button variant="ghost" className="px-2 text-primary" onClick={acoes.onEditar}>Editar</Button>
          {aberto && acoes.onPagamento && !jaPagou(s) && (naFila || !(s.dam_issued || s.comunicado_emitido)) && <Button variant="ghost" className="px-2 text-primary" onClick={acoes.onPagamento}>Registrar pagamento</Button>}
          {aberto && escolhe && <Button variant="ghost" className="px-2 text-primary" onClick={acoes.onFinalizar}>Finalizar</Button>}
          {aberto && <Button variant="ghost" className="px-2 text-primary" onClick={acoes.onCancelar}>Cancelar</Button>}
          <Button variant="ghost" className="px-2 text-primary" onClick={acoes.onVerFicha}>Ver ficha toda</Button>
        </div>
      </div>
    </div>
  );
}
