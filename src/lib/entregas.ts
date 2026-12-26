import { inteiro } from '@/lib/analises';
import { normalizeText } from '@/lib/text';

export interface Lote {
  id: string; nome: string; tipo_id: string; tipo: string | null; foto: string | null; unidade: string | null; inicial: number;
  entregue: number; reservado: number; restante: number;
  /** Entregas marcadas e ainda não feitas, e pessoas que já receberam. */
  esperam: number; receberam: number; lugares: number;
  primeira: string | null; ultima: string | null; mais_antiga: string | null;
  /** Quanto ficou com as cinco pessoas que mais receberam. */
  cinco: number;
  fornecedor: string | null; chegou: string | null; notas: string | null; tecnico_id: string | null; tecnico: string | null; usa_termo: boolean; termo_objeto: string | null;
}
export interface PainelEntregas {
  lotes: Lote[]; meses: { ano: number; mes: number; n: number }[]; faltam: number; entregues: number; atrasadas: number; mais_antiga: string | null; sem_lote: number; sem_termo: number;
  alcance: { todos: number; entrega: number; servico: number }; vezes: { lotes: number; pessoas: number }[];
  tipos: { id: string; nome: string | null; n: number }[]; lugares: { id: string; nome: string; todos: number; receberam: number }[];
}
export interface DentroDoLote { dias: { dia: string; n: number; q: number }[]; pessoas: { q: number; n: number }[]; lugares: { id: string | null; nome: string | null; pessoas: number; q: number }[] }
export interface ItemEntrega {
  id: string; produtor_id: string; produtor: string; tipo: string | null; foto: string | null; lotes: { id: string; nome: string; q: number; unidade: string | null }[]; q: number;
  lugar_id: string | null; lugar: string | null; feita: boolean; dia: string | null; marcada: string | null; termo: boolean;
}
export interface ListaEntregas { total: number; faltam: number; pessoas: number; itens: ItemEntrega[] }
export interface FiltrosEntregas { busca?: string; situacao?: string; lote?: string; assentamento?: string; produtor?: string; ano?: string; mes?: string; so?: string; ordem?: string }

/** O que vai para o banco. `itens` vazio = entrega sem lote; ausente = não mexe no lote. */
export interface EntregaParaSalvar {
  id?: string; produtor: string; tipo: string; itens?: { lote: string; q: number }[]; quantidade: number | null;
  inicio: string | null; fim: string | null; notas: string; dia: string | null;
}

const PELO_TIPO: [RegExp, string, string][] = [[/muda/, 'muda', 'mudas'], [/alevin|peixe/, 'alevino', 'alevinos'], [/kit/, 'kit', 'kits']];
const PLURAL: Record<string, string> = { unidade: 'unidades', saco: 'sacos', caixa: 'caixas', litro: 'litros', dose: 'doses' };
/** "mudas", "kits", "kg": o nome do que se entrega, para vir depois do número. */
export function oQue(unidade: string | null | undefined, tipo: string | null | undefined, n = 2): string {
  const u = (unidade || 'unidade').trim(), um = n !== 0 && Math.abs(n) < 2;
  const achou = u === 'unidade' ? PELO_TIPO.find(([r]) => r.test(normalizeText(tipo ?? ''))) : undefined;
  return achou ? achou[um ? 1 : 2] : um ? u : PLURAL[u] ?? u;
}
export const quantos = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
export const comNome = (n: number, unidade: string | null | undefined, tipo: string | null | undefined) => `${quantos(n)} ${oQue(unidade, tipo, n)}`;
export const gente = (n: number, um = 'pessoa', varios = 'pessoas') => `${inteiro(n)} ${n === 1 ? um : varios}`;
export const porcento = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

export type Situacao = 'falta' | 'tudo' | 'sobra' | 'novo';
export function situacaoDoLote(l: Pick<Lote, 'reservado' | 'esperam' | 'entregue' | 'restante'>): Situacao {
  return l.esperam > 0 ? 'falta' : l.entregue <= 0 ? 'novo' : l.restante > 0 ? 'sobra' : 'tudo';
}
export const NOME_DA_SITUACAO: Record<Situacao, string> = { falta: 'Falta entregar', tudo: 'Tudo entregue', sobra: 'Entregue', novo: 'Nada entregue ainda' };
export const chegouDepois = (l: Pick<Lote, 'primeira' | 'chegou'>) => !!l.primeira && !!l.chegou && l.primeira < l.chegou;

/** O que sobrou, separado por unidade: muda não se soma com quilo. */
export function sobras(lotes: Lote[]): { lotes: number; texto: string; valor: number } | null {
  const l = lotes.filter((x) => situacaoDoLote(x) === 'sobra');
  if (!l.length) return null;
  const nomes = new Set(l.map((x) => oQue(x.unidade, x.tipo))), em = `em ${l.length === 1 ? '1 lote' : `${l.length} lotes`}`;
  if (nomes.size > 1) return { lotes: l.length, valor: l.length, texto: l.length === 1 ? 'lote com sobra' : 'lotes com sobra' };
  const valor = l.reduce((s, x) => s + x.restante, 0);
  return { lotes: l.length, valor, texto: `${oQue(l[0].unidade, l[0].tipo, valor)} ${valor < 2 ? 'sobrou' : 'sobraram'} ${em}` };
}

export interface Faixa { nome: string; pessoas: number }
/** Quanto cada pessoa levou, em poucas faixas redondas. Poucos valores diferentes: um para cada. */
export function faixas(valores: { q: number; n: number }[]): Faixa[] {
  const v = [...valores].sort((a, b) => a.q - b.q), total = v.reduce((s, x) => s + x.n, 0);
  if (v.length <= 4) return v.map((x) => ({ nome: quantos(x.q), pessoas: x.n }));
  const ate = (parte: number) => { let s = 0; return v.find((x) => (s += x.n) >= total * parte)!.q; };
  const redondo = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 5, 10].map((k) => k * p).find((k) => k >= x * 0.999)!; };
  const maior = v[v.length - 1].q, cortes = [...new Set([0.25, 0.6, 0.9].map((p) => redondo(ate(p))))].filter((c) => c < maior);
  const inteiros = v.every((x) => Number.isInteger(x.q)), soma = (de: number, a: number) => v.reduce((s, x) => s + (x.q > de && x.q <= a ? x.n : 0), 0);
  return [...cortes, Infinity].map((c, i) => {
    const de = cortes[i - 1] ?? 0;
    return { nome: i === 0 ? `até ${quantos(c)}` : c === Infinity ? `mais de ${quantos(de)}` : `${quantos(inteiros ? de + 1 : de)} a ${quantos(c)}`, pessoas: soma(de, c) };
  }).filter((f) => f.pessoas > 0);
}

export interface Degrau { dia: string; saiu: number; resta: number; n: number }
/** O estoque depois de cada dia de entrega, e o dia em que mais saiu. */
export function degraus(inicial: number, dias: DentroDoLote['dias']): { passos: Degrau[]; maior: Degrau | null } {
  let resta = inicial;
  const passos = dias.map((d) => ({ dia: d.dia, saiu: d.q, n: d.n, resta: (resta = Math.round((resta - d.q) * 1000) / 1000) }));
  return { passos, maior: passos.reduce<Degrau | null>((m, p) => (!m || p.saiu > m.saiu ? p : m), null) };
}

/** Lugares onde a média por pessoa passa do dobro da média do lote. */
export function muitoParaPoucos(lugares: DentroDoLote['lugares']): Set<string | null> {
  const q = lugares.reduce((s, l) => s + l.q, 0), p = lugares.reduce((s, l) => s + l.pessoas, 0);
  return new Set(lugares.filter((l) => l.pessoas > 0 && lugares.length > 1 && l.q / l.pessoas > (2 * q) / p).map((l) => l.id));
}

/** De cada 100 produtores, quantos em cada grupo. A soma é sempre 100. */
export function cemBolinhas(partes: number[]): number[] {
  const total = partes.reduce((s, x) => s + x, 0);
  if (!total) return partes.map(() => 0);
  const exato = partes.map((x) => (x / total) * 100), base = exato.map(Math.floor), falta = 100 - base.reduce((s, x) => s + x, 0);
  [...exato.keys()].sort((a, b) => exato[b] - base[b] - (exato[a] - base[a])).slice(0, falta).forEach((i) => { base[i] += 1; });
  return base;
}
