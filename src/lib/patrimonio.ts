import { dinheiro } from '@/lib/dams';
import { normalizeText } from '@/lib/text';

export type Estado = 'otimo' | 'bom' | 'ruim' | 'pessimo';
export const ESTADOS: [Estado, string][] = [['otimo', 'Ótimo'], ['bom', 'Bom'], ['ruim', 'Ruim'], ['pessimo', 'Péssimo']];
export const nomeDoEstado = (e: string | null | undefined) => ESTADOS.find(([v]) => v === e)?.[1] ?? null;

/** Um cartão da estante: todos os bens de mesmo nome e tipo. */
export interface Cartao { id: string; nome: string; tipo: string; n: number; num: string; menor: number | null; maior: number | null; sem_valor: number; sem_lugar: number; atencao: number; foto: string | null }
export interface Estante {
  resumo: { n: number; valor: number; sem_valor: number; atual: number; com_atual: number; baixados: number };
  tipos: { nome: string; n: number; valor: number }[]; anos: number[]; abas: Record<string, number>; bens: number; total: number; cartoes: Cartao[];
}
export interface Unidades { total: number; valor: number; itens: { id: string; num: string; lugar: string | null; valor: number | null; estado: Estado | null }[] }
export interface Sugestoes { lugares: string[]; pessoas: { nome: string; telefone: string | null }[] }
export interface FiltrosBens { busca?: string; tipo?: string; situacao?: string; ano?: string; nome?: string }

export interface Bem {
  id: string; name: string; description: string | null; patrimony_number: string; patrimony_number_state: string | null; value: number | null; current_value: number | null; category: string | null; acquisition_date: string | null;
  location: string | null; responsible_name: string | null; responsible_phone: string | null; condition: Estado | null; written_off: boolean; image_url: string | null; image_url_2: string | null; image_url_3: string | null;
  latitude: number | null; longitude: number | null; chassis: string | null; notes: string | null; created_at: string | null;
}
export interface Mudanca { dia: string; lugar: string; pessoa: string; telefone: string; estado: Estado | ''; nota: string }
/** Como o bem estava antes da mudança, para desfazer. */
export interface Antes { lugar: string | null; responsavel: string | null; telefone: string | null; estado: string | null }

export const SITUACOES: [string, string, string][] = [
  ['sem_lugar', 'Sem lugar', 'sem lugar informado'], ['sem_responsavel', 'Sem responsável', 'sem responsável'], ['sem_estado', 'Sem estado', 'sem estado de conservação'], ['sem_foto', 'Sem foto', 'sem foto'], ['sem_valor', 'Sem valor', 'sem valor de compra'],
  ['otimo', 'Estado ótimo', 'em estado ótimo'], ['bom', 'Estado bom', 'em estado bom'], ['ruim', 'Estado ruim', 'em estado ruim'], ['pessimo', 'Estado péssimo', 'em estado péssimo'], ['baixa', 'Com baixa', 'com baixa'],
];

const NO_PLURAL: Record<string, string> = { Veículo: 'Veículos', Implemento: 'Implementos', Equipamento: 'Equipamentos', Móvel: 'Móveis', Imóvel: 'Imóveis', Outro: 'Outros' };
export const tipos = (t: string) => NO_PLURAL[t] ?? t;
const CORES = ['Veículo', 'Implemento', 'Equipamento', 'Móvel'];

/** As partes do valor. A cor é do tipo, não da posição; os tipos raros dividem a última. */
export function partesDoValor(l: Estante['tipos']): { nome: string; cor: number; valor: number; n: number }[] {
  const partes = CORES.map((t, cor) => ({ t, cor, x: l.find((y) => y.nome === t) })).filter((p) => p.x).map((p) => ({ nome: tipos(p.t), cor: p.cor, valor: p.x!.valor, n: p.x!.n }));
  const resto = l.filter((x) => !CORES.includes(x.nome));
  return resto.length ? [...partes, { nome: resto.length === 1 ? tipos(resto[0].nome) : 'Outros', cor: 4, valor: resto.reduce((s, x) => s + x.valor, 0), n: resto.reduce((s, x) => s + x.n, 0) }] : partes;
}

/** "R$ 420,00 cada", "de R$ 18,00 a R$ 150,00" ou "Sem valor". */
export function preco(c: Pick<Cartao, 'n' | 'menor' | 'maior' | 'sem_valor'>): string {
  if (c.menor === null || c.maior === null) return 'Sem valor';
  if (c.menor !== c.maior) return `de ${dinheiro(c.menor)} a ${dinheiro(c.maior)}`;
  return c.n > 1 && !c.sem_valor ? `${dinheiro(c.menor)} cada` : dinheiro(c.menor);
}
export const bens = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'bem' : 'bens'}`;

/** As sugestões que combinam com o que já foi digitado; some quando o texto já é uma delas. */
export function combinam<T>(l: T[], texto: string, nome: (x: T) => string, max = 6): T[] {
  const t = normalizeText(texto.trim());
  if (l.some((x) => normalizeText(nome(x)) === t)) return [];
  return l.filter((x) => normalizeText(nome(x)).includes(t)).slice(0, max);
}
