/** Regras de apresentação das DAMs. Os números vêm prontos do banco (dams_resumo e dams_lista). */
import { temPosto } from '@/lib/damUtils';
import type { CancelamentoAlvo } from '@/components/CancelamentoRestituicaoDialog';
import type { ItemDam, MesDams } from '@/hooks/useDams';

export const dinheiro = (v: number | string | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const numero = (v: number | string | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 71900 → "71,9 mil"; 604,30 → "604". Só para as barras do gráfico. */
export const resumido = (v: number) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : Math.round(v).toLocaleString('pt-BR'));

/** O que a pessoa digita vira dinheiro pelos centavos: "121115" → "1.211,15". Ponto e vírgula não confundem. */
export function mascaraValor(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  return digitos ? numero(parseInt(digitos, 10) / 100) : '';
}
export const lerValor = (texto: string) => (parseInt(texto.replace(/\D/g, ''), 10) || 0) / 100;

const dois = (n: number) => String(n).padStart(2, '0');
export const diaDeHoje = (hoje = new Date()) => `${hoje.getFullYear()}-${dois(hoje.getMonth() + 1)}-${dois(hoje.getDate())}`;
export const dataCurta = (d: string | null | undefined, comAno = true) => (d ? d.substring(0, 10).split('-').reverse().slice(0, comAno ? 3 : 2).join('/') : '');

export function diasDesde(d: string | null | undefined, hoje = new Date()): number | null {
  if (!d) return null;
  const [a, m, dia] = d.substring(0, 10).split('-').map(Number);
  return Math.max(0, Math.round((Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) - Date.UTC(a, m - 1, dia)) / 86_400_000));
}
export const haDias = (n: number) => (n === 0 ? 'hoje' : n === 1 ? 'há 1 dia' : `há ${n} dias`);

/** Uma data de pagamento possível: nem antes de 2020 (ano digitado errado) nem no futuro. */
export function erroNaData(d: string, hoje = new Date()): string | null {
  if (!d) return 'Informe a data do pagamento.';
  if (d < '2020-01-01') return 'Confira o ano da data.';
  if (d > diaDeHoje(hoje)) return 'A data ainda não chegou.';
  return null;
}

const teve = (m: MesDams) => m.total > 0 || m.devolucoes > 0;
/** Do primeiro mês com movimento até hoje (em outros anos, até dezembro). De 0 a 11. */
export function mesesDoGrafico(ano: number, meses: MesDams[], hoje = new Date()): number[] {
  const fim = ano === hoje.getFullYear() ? hoje.getMonth() : 11;
  const primeiro = meses.findIndex(teve);
  const inicio = primeiro < 0 ? Math.max(0, fim - 5) : Math.min(primeiro, Math.max(0, fim - 5));
  return Array.from({ length: Math.max(1, fim - inicio + 1) }, (_, i) => inicio + i);
}
/** Mês aberto ao entrar: o atual, se já teve pagamento; senão, o último que teve. */
export function mesInicial(ano: number, meses: MesDams[], hoje = new Date()): number {
  const fim = ano === hoje.getFullYear() ? hoje.getMonth() : 11;
  for (let m = fim; m >= 0; m--) if (teve(meses[m])) return m;
  return fim;
}

/** O atendimento no formato das listas de DAM, para abrir a janela de pagamento a partir da ficha dele. */
export function itemDoAtendimento(s: any): ItemDam {
  const posto = temPosto(s);
  return {
    id: s.id, produtor: s.producers?.name ?? null, tipo: s.demand_types?.name ?? null, lugar: s.settlements?.name ?? null, status: s.status, horas: s.worked_hours ?? null, pedido_em: s.scheduled_date ?? null,
    valor: posto ? s.posto_valor : s.dam_value ?? null, dia: posto ? s.posto_pago_em : s.dam_paid_at ?? s.dam_revisao_pago_em ?? null,
    dam_valor: s.dam_value ?? null, dam_emitida: !!s.dam_issued, comprovante: s.dam_receipt_url ?? null, comunicado: !!s.comunicado_emitido, motivo: s.cancellation_reason ?? null,
    oficio: s.restituicao_oficio ?? null, oficio_em: null, posto, posto_comprovante: s.posto_comprovante ?? null, revisao_do_posto: !!s.posto_revisao_em, informado_por: null,
  };
}

/** Dados do ofício de devolução (e do cancelamento) a partir do atendimento e do cadastro do produtor. */
export function alvoDoCancelamento(s: any, produtor: any, categoria: string | null | undefined): CancelamentoAlvo {
  return {
    id: s.id, status: s.status, dam_paid: s.dam_paid, dam_value: s.dam_value,
    produtor: { nome: produtor?.name || s.producers?.name || '', cpf: produtor?.cpf || '', telefone: produtor?.phone || s.producers?.phone || '' },
    tipo: { nome: s.demand_types?.name || '', categoria: categoria ?? null },
    comunidade: [s.settlements?.name, s.producers?.glebas?.name || produtor?.glebas?.name || s.locations?.name].filter(Boolean).join(' - '),
    comprovanteUrl: s.dam_receipt_url ?? null, restituicaoOficioId: s.restituicao_oficio_id ?? null, motivoCancelamento: s.cancellation_reason ?? null,
  };
}
