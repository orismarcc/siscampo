import type { AtendimentoAssociacao } from '@/lib/associacoes';

export type Situacao = 'fila' | 'exec' | 'feito';
export const SITUACOES: { id: Situacao; rotulo: string; contador: string; cor: string }[] = [
  { id: 'fila', rotulo: 'Na fila', contador: 'na fila', cor: 'bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100' },
  { id: 'exec', rotulo: 'Em execução', contador: 'em execução', cor: 'bg-blue-100 text-blue-950 dark:bg-blue-950 dark:text-blue-100' },
  { id: 'feito', rotulo: 'Finalizado', contador: 'finalizados', cor: 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100' },
];
export const situacaoDe = (a: Pick<AtendimentoAssociacao, 'situacao'>) => SITUACOES.find((s) => s.id === (a.situacao ?? 'feito'))!;

export interface Associado {
  id: string; associacao_id: string; nome: string; cpf: string; telefone: string | null; comunidade: string;
  latitude: number | string | null; longitude: number | string | null; referencia: string | null; associado: boolean;
  created_at: string; updated_at: string;
}
export interface Opcoes {
  associacao: string; funcao: 'presidente' | 'colaborador';
  servicos: { id: string; nome: string; ativo: boolean }[];
  maquinas: { id: string; nome: string; cedida: boolean }[];
}

export const digitos = (v: string) => v.replace(/\D/g, '');
export const formatarCpf = (v: string) => digitos(v).slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
export const mapa = (p: Pick<Associado, 'latitude' | 'longitude'>) => (p.latitude != null && p.longitude != null ? `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}` : null);
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Procura por nome ou CPF. */
export function acharAssociados(lista: Associado[], busca: string) {
  const t = semAcento(busca.trim()), n = digitos(busca);
  return t ? lista.filter((p) => semAcento(p.nome).includes(t) || (n.length >= 3 && n === t.replace(/[.\s-]/g, '') && p.cpf.includes(n))) : lista;
}
