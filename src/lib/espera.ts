/** Regras da tela de Atendimentos por espera. Os grupos vêm prontos do banco (atendimentos_pagina). */

import { pagoNoPosto } from '@/lib/damUtils';

export type GrupoEspera = '' | 'pagos' | 'fila' | 'falta_pagar' | 'sem_dam';

export const GRUPOS: { id: GrupoEspera; nome: string }[] = [
  { id: 'pagos', nome: 'Pagaram e esperam' },
  { id: 'fila', nome: 'Na fila' },
  { id: 'falta_pagar', nome: 'Falta pagar' },
  { id: 'sem_dam', nome: 'Sem DAM' },
];

type Servico = {
  status: string; scheduled_date: string; dam_paid?: boolean | null; dam_paid_at?: string | null; posto_pago_em?: string | null; posto_revisao_em?: string | null;
  demand_type_id?: string | null; settlement_id?: string | null; operator_id?: string | null;
};

const meioDia = (d: string) => new Date(`${d.substring(0, 10)}T12:00:00`);

/** Dias de espera: desde o pagamento (DAM ou posto); sem pagamento, desde o pedido. Nunca negativo. */
export function diasDeEspera(s: Servico, hoje = new Date()): number {
  const desde = (s.dam_paid ? s.dam_paid_at : pagoNoPosto(s) ? s.posto_pago_em : null) || s.scheduled_date;
  if (!desde) return 0;
  const h = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12);
  return Math.max(0, Math.round((h.getTime() - meioDia(desde).getTime()) / 86_400_000));
}

/** Tipos de atendimento que não usam operador (mesma regra do formulário). */
export const usaOperador = (categoria?: string | null) =>
  categoria !== 'assistencia_tecnica' && categoria !== 'implementos_equipamentos';

export interface OperadorSugerido { id: string; nome: string; atendeLocal: boolean; fazTipo: boolean; naFila: number }

/**
 * Operadores ativos para um atendimento, os mais indicados primeiro: quem faz aquele
 * serviço, depois quem já atende o assentamento, depois quem tem menos na fila.
 * Cadastro vazio = sem restrição de tipo (mesma regra do celular do operador).
 */
export function operadoresPara(
  s: Servico,
  operadores: { id: string; name: string; is_active: boolean }[],
  tipos: Record<string, string[]>,
  assentamentos: Record<string, string[]>,
  fila: Record<string, number>,
): OperadorSugerido[] {
  return operadores
    .filter((o) => o.is_active)
    .map((o) => ({
      id: o.id,
      nome: o.name,
      fazTipo: !tipos[o.id]?.length || tipos[o.id].includes(s.demand_type_id ?? ''),
      atendeLocal: !!s.settlement_id && (assentamentos[o.id] ?? []).includes(s.settlement_id),
      naFila: fila[o.id] ?? 0,
    }))
    .sort((a, b) => Number(b.fazTipo) - Number(a.fazTipo) || Number(b.atendeLocal) - Number(a.atendeLocal)
      || a.naFila - b.naFila || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Dos atendimentos parados de um lugar, os que o operador faz (sem tipos no cadastro = faz todos). */
export function semQuemAtenda<T extends { demand_type_id: string }>(
  parados: T[], tiposDoOperador: string[] | undefined, categoriaDoTipo: (tipo: string) => string | undefined,
): T[] {
  return parados.filter((s) => usaOperador(categoriaDoTipo(s.demand_type_id)) && (!tiposDoOperador?.length || tiposDoOperador.includes(s.demand_type_id)));
}
