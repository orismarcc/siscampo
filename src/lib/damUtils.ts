/**
 * Utilitários centralizados para regras de negócio de DAM (Documento de Arrecadação Municipal).
 * Fonte única da verdade para o threshold de atraso — nunca reimplemente inline.
 */

/** Número de dias após a emissão em que uma DAM não paga é considerada em atraso. */
export const DAM_OVERDUE_DAYS = 30;

/**
 * Retorna `true` se a DAM está em atraso:
 * - Não foi paga
 * - Tem data de emissão registrada
 * - A data de emissão passou há mais de `DAM_OVERDUE_DAYS` dias
 *
 * @param dam_issued_at - String YYYY-MM-DD vinda do banco de dados
 * @param dam_paid      - Indica se a DAM já foi paga
 */
export function isDamOverdue(
  dam_issued_at: string | null | undefined,
  dam_paid: boolean | null | undefined,
): boolean {
  if (dam_paid) return false;
  if (!dam_issued_at) return false;
  const issued = new Date(dam_issued_at + 'T12:00:00');
  const diffDays = Math.floor((Date.now() - issued.getTime()) / 86_400_000);
  return diffDays > DAM_OVERDUE_DAYS;
}

/**
 * DAM informada como paga pelo Coordenador, aguardando a confirmação do Secretário,
 * Diretor de Campo ou Supervisor. Enquanto isso NÃO é paga nem conta no arrecadado.
 */
export function damEmRevisao(s: { dam_paid?: boolean | null; dam_revisao_em?: string | null } | null | undefined): boolean {
  return !!s && !s.dam_paid && !!s.dam_revisao_em;
}

export type Posto = { posto_pago_em?: string | null; posto_revisao_em?: string | null; posto_sem_data?: boolean | null };
/** Tem pagamento no posto registrado, mesmo quando ninguém anotou o dia. */
export const temPosto = (s: Posto | null | undefined) => !!s?.posto_pago_em || !!s?.posto_sem_data;
/** Combustível pago direto no posto e confirmado. Não é DAM: nunca entra em soma de DAM. */
export const pagoNoPosto = (s: Posto | null | undefined) => temPosto(s) && !s?.posto_revisao_em;
/** Informado pelo Coordenador, falta confirmar. */
export const postoEmRevisao = (s: Posto | null | undefined) => temPosto(s) && !!s?.posto_revisao_em;
/** Já pagou, por DAM ou no posto (mesma regra do banco: função pagou). */
export const jaPagou = (s: (Posto & { dam_paid?: boolean | null }) | null | undefined) => !!s?.dam_paid || pagoNoPosto(s);
/** Desde quando conta o prazo: o dia do comunicado; sem ele, o da emissão. */
export const inicioDoPrazo = (s: { comunicado_em?: string | null; dam_issued_at?: string | null }) => s.comunicado_em ?? s.dam_issued_at ?? null;

/** Comunicado ou DAM há mais de 30 dias sem pagamento nenhum. Cancelado não se cobra. */
export function damAtrasada(s: Posto & { status?: string | null; dam_issued?: boolean | null; comunicado_emitido?: boolean | null; dam_paid?: boolean | null; dam_revisao_em?: string | null; comunicado_em?: string | null; dam_issued_at?: string | null }): boolean {
  if (s.status === 'cancelled' || temPosto(s) || damEmRevisao(s) || !(s.dam_issued || s.comunicado_emitido)) return false;
  return isDamOverdue(inicioDoPrazo(s), s.dam_paid);
}

/**
 * Valor de uma DAM que conta na arrecadação (e no total de DAMs do produtor).
 * - Só DAM paga conta.
 * - Restituição CONFIRMADA: o valor restituído é descontado.
 * - Cancelado (com ou sem ofício pelo sistema): a DAM paga continua contando
 *   enquanto a restituição estiver pendente — o banco marca todo cancelado com
 *   DAM paga como "pendente" — e é descontada quando a restituição é confirmada.
 */
export function valorDamArrecadado(s: {
  dam_paid?: boolean | null;
  dam_value?: number | string | null;
  status?: string | null;
  restituicao_status?: string | null;
  restituicao_valor?: number | string | null;
}): number {
  if (!s?.dam_paid) return 0;
  const valor = Number(s.dam_value) || 0;
  if (s.restituicao_status === 'confirmada') {
    return Math.max(0, valor - (Number(s.restituicao_valor) || 0));
  }
  return valor;
}

/** Valor restituído (confirmado) de um atendimento. */
export function valorRestituido(s: { restituicao_status?: string | null; restituicao_valor?: number | string | null }): number {
  return s?.restituicao_status === 'confirmada' ? Number(s.restituicao_valor) || 0 : 0;
}
