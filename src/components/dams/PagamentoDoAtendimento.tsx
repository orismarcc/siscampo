import { useState } from 'react';
import { Check, Clock, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useProfilesMap } from '@/hooks/useAuditLog';
import { abrirComprovante } from '@/lib/comprovantes';
import { dataCurta, diasDesde, dinheiro, haDias, itemDoAtendimento } from '@/lib/dams';
import { damAtrasada, damEmRevisao, inicioDoPrazo, postoEmRevisao, temPosto } from '@/lib/damUtils';
import { cn } from '@/lib/utils';
import { JanelaPagamento, type PedidoDePagamento } from './JanelaPagamento';

/** Pagamento na ficha do atendimento: DAM ou combustível pago direto no posto. */
export function PagamentoDoAtendimento({ service: s, categoria, onEditar }: { service: any; categoria?: string | null; onEditar?: () => void }) {
  const { isFullAdmin, isCoordenador } = useAuth();
  const { toast } = useToast();
  const { data: nomes } = useProfilesMap();
  const [pedido, setPedido] = useState<PedidoDePagamento | null>(null);
  const abrir = (p: PedidoDePagamento) => setPedido({ ...p, naFicha: true });
  const item = itemDoAtendimento(s);
  const posto = !s.dam_paid && temPosto(s), emRevisao = damEmRevisao(s) || postoEmRevisao(s);
  const cobrado = !!s.dam_issued || !!s.comunicado_emitido;
  // Visita técnica e entrega não têm pagamento; cancelado sem pagamento não se cobra.
  const semPagamento = !s.dam_paid && !posto && !emRevisao;
  if (semPagamento && (s.status === 'cancelled' || (!cobrado && (categoria === 'entregas' || categoria === 'assistencia_tecnica')))) return null;

  const ver = () => {
    if (posto) abrirComprovante(s.posto_comprovante).catch((e: Error) => toast({ title: e.message, variant: 'destructive' }));
    else window.open(s.dam_receipt_url, '_blank', 'noopener');
  };
  const forma = posto ? 'posto' : 'dam';
  // O Coordenador não vê valor de DAM; o do posto foi ele mesmo quem digitou.
  const valor = posto ? s.posto_valor : isCoordenador ? null : s.dam_value;
  const quando = s.dam_paid ? s.dam_paid_at : posto ? s.posto_pago_em : s.dam_revisao_pago_em;
  const quem = nomes?.get(posto ? s.posto_registrado_por : damEmRevisao(s) ? s.dam_revisao_por : '');
  const comprovante = posto ? s.posto_comprovante : isCoordenador ? null : s.dam_receipt_url;
  const podeMexer = isFullAdmin || (isCoordenador && posto && emRevisao);
  const prazo = diasDesde(inicioDoPrazo(s));

  return (
    <>
      <Separator />
      <section aria-labelledby="pagamento-do-atendimento" className="space-y-3">
        <h3 id="pagamento-do-atendimento" className="text-base font-bold">Pagamento</h3>
        {semPagamento ? (<>
          <p className={cn('text-[15px] text-muted-foreground', damAtrasada(s) && 'font-semibold text-red-800 dark:text-red-300')}>
            {!cobrado ? 'Nenhum pagamento registrado neste atendimento.'
              : `${s.dam_issued ? 'DAM emitida' : 'Comunicado enviado'}${prazo === null ? '' : ` ${haDias(prazo)}`} e ainda sem pagamento.`}
          </p>
          {(isFullAdmin || isCoordenador) && (
            <div className="space-y-2">
              <Button className="h-12 w-full text-base" onClick={() => (isFullAdmin ? abrir({ modo: 'novo', item, forma: 'dam' }) : onEditar?.())}>{isFullAdmin ? 'Registrar DAM paga' : 'Informar DAM paga'}</Button>
              <Button variant="outline" className="h-12 w-full text-base" onClick={() => abrir({ modo: 'novo', item, forma: 'posto', soPosto: isCoordenador })}><Paperclip className="mr-2 h-4 w-4" />Combustível pago no posto</Button>
            </div>
          )}
        </>) : (
          <div className="rounded-xl border bg-card p-4">
            <div className="flex gap-3">
              {emRevisao && !s.dam_paid ? <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden /> : <Check className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />}
              <div className="min-w-0 text-[15px]">
                <p className="text-base font-bold">{posto ? 'Pago no posto, sem DAM' : 'DAM paga'}{emRevisao && !s.dam_paid ? ': falta confirmar' : ''}</p>
                {posto && !quando && <p>Dia e valor não anotados.</p>}
                <p>{[Number(valor) > 0 && dinheiro(valor), quando && `${Number(valor) > 0 ? 'em' : 'Em'} ${dataCurta(quando)}`].filter(Boolean).join(' ')}</p>
                {quem && <p className="text-sm text-muted-foreground">Registrado por {quem}</p>}
                {emRevisao && !s.dam_paid && !isFullAdmin && <p className="text-sm text-muted-foreground">O Diretor, o Supervisor ou o Secretário precisa confirmar.</p>}
                {!comprovante && !isCoordenador && <p className="text-sm text-amber-800 dark:text-amber-300">Sem comprovante anexado.</p>}
              </div>
            </div>
            {(comprovante || podeMexer) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {comprovante && <Button variant="outline" className="h-11 flex-1" onClick={ver}><Paperclip className="mr-2 h-4 w-4" />Ver comprovante</Button>}
                {podeMexer && (emRevisao && !s.dam_paid && isFullAdmin
                  ? <Button className="h-11 flex-1" onClick={() => abrir({ modo: 'confirmar', item, forma })}>Conferir</Button>
                  : <Button variant="outline" className="h-11" onClick={() => abrir({ modo: 'corrigir', item, forma, soPosto: isCoordenador })}>{posto && !comprovante ? 'Completar' : 'Corrigir'}</Button>)}
              </div>
            )}
          </div>
        )}
      </section>
      <JanelaPagamento pedido={pedido} fechar={() => setPedido(null)} />
    </>
  );
}
