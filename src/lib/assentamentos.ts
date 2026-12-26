import { diasDesde, haDias } from '@/lib/dams';
import { textIncludes } from '@/lib/text';

/** Um lugar com os números dele, como vem do banco (assentamentos_resumo). */
export interface Lugar {
  id: string; nome: string; criado: string | null;
  produtores: number; atendidos: number; so_entrega: number;
  feitos: number; patrulha: number; execucao: number; esperando: number; desde: string | null; ultimo: string | null; entregas: number;
  tipos: { nome: string; feitos: number; esperando: number }[]; glebas: string[]; operadores: string[]; em_uso: boolean;
}
export interface QuemFalta { id: string; nome: string; telefone: string | null; gleba: string | null; pedido: string | null; execucao: boolean; entrega: boolean }

export type Quadro = 'esperando' | 'sem_operador' | 'metade';
export type Ordem = 'nome' | 'falta' | 'espera';
export const ORDENS: { id: Ordem; nome: string }[] = [{ id: 'nome', nome: 'Nome' }, { id: 'falta', nome: 'Falta atender' }, { id: 'espera', nome: 'Espera maior' }];

export const falta = (l: Lugar) => Math.max(0, l.produtores - l.atendidos);
/** De 0 a 1: até onde a Secretaria já chegou. */
export const caminho = (l: Lugar) => (l.produtores ? Math.min(1, l.atendidos / l.produtores) : 0);

const NO_QUADRO: Record<Quadro, (l: Lugar) => boolean> = {
  esperando: (l) => l.esperando > 0,
  sem_operador: (l) => l.operadores.length === 0,
  metade: (l) => l.produtores > 0 && l.atendidos * 2 < l.produtores,
};
export const noQuadro = (l: Lugar, q: Quadro | null) => !q || NO_QUADRO[q](l);
export const contar = (lugares: Lugar[], q: Quadro) => (q === 'esperando' ? lugares.reduce((n, l) => n + l.esperando, 0) : lugares.filter(NO_QUADRO[q]).length);

const porNome = (a: Lugar, b: Lugar) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
const ORDENAR: Record<Ordem, (a: Lugar, b: Lugar) => number> = {
  nome: porNome,
  falta: (a, b) => falta(b) - falta(a) || porNome(a, b),
  // O pedido mais antigo primeiro; quem não tem ninguém esperando fica no fim.
  espera: (a, b) => (a.desde ?? '9999').localeCompare(b.desde ?? '9999') || b.esperando - a.esperando || porNome(a, b),
};
export const mostrar = (lugares: Lugar[], q: Quadro | null, ordem: Ordem, busca: string) =>
  lugares.filter((l) => noQuadro(l, q) && textIncludes(l.nome, busca.trim())).sort(ORDENAR[ordem]);

/** "há 12 dias", "há 3 meses", "há 2 anos". */
export function haQuanto(dia: string | null, hoje = new Date()): string {
  const d = diasDesde(dia, hoje);
  if (d === null) return '';
  if (d < 45) return haDias(d);
  const meses = Math.round(d / 30.44);
  return meses < 24 ? `há ${meses} meses` : `há ${Math.floor(d / 365.25)} anos`;
}
