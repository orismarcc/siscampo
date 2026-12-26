/** Contas da tela Análises. As linhas vêm prontas do banco (função `analises`); aqui só se filtra e soma. */
import { MESES } from '@/lib/painel';

export interface DadosAnalises {
  ano: number | null;
  anos: number[];
  lugares: { id: string; nome: string | null }[];
  tipos: { id: string; nome: string; categoria: string | null; op: string | null }[];
  quem: { id: string; nome: string | null; tecnico: boolean }[];
  /** [ano, mês, dia, lugar, tipo, quem fez, produtor, horas, hectares, litros, toneladas] */
  servicos: (number | null)[][];
  /** [ano, mês, dia, lugar, produtor, entrega, tipo, quantidade]: uma linha por item entregue. */
  entregas: (number | null)[][];
  /** [ano, mês, pedidos] */
  cadastrados: number[][];
  manutencoes: { id: string; maquina: string | null; descricao: string | null; inicio: string; fim: string | null }[];
}

export type Medida = 'n' | 'h' | 'ha' | 'l';
export type Dimensao = 'mes' | 'lugar' | 'tipo' | 'quem';
/** O que está ligado na tela. `mes` vai de 0 a 11; `quem` vazio são os sem operador anotado. */
export interface Filtro { mes?: number; categoria?: string; tipo?: string; lugar?: string; quem?: string }

export interface Feito {
  ano: number; mes: number; dia: number; lugar: string; tipo: string; categoria: string; quem: string; produtor: number;
  n: 1; h: number; ha: number; l: number;
  /** Litros anotados, mesmo onde o diesel não entra na soma da patrulha. */
  litros: number;
  t: number;
  /** Horas e área anotadas em qualquer serviço (quadro do município). */
  horasTodas: number; areaToda: number;
}
export interface Entregue { ano: number; mes: number; dia: number; lugar: string; tipo: string; produtor: number; entrega: number; q: number }
export interface Base {
  feitos: Feito[]; entregues: Entregue[];
  nomes: Record<'lugar' | 'tipo' | 'quem', Map<string, string>>;
  tecnicos: Set<string>;
}

export const PATRULHA = 'patrulha_mecanizada', CALCARIO = 'calcario', INSUMOS = 'logistica_insumos', VISITA = 'assistencia_tecnica';
export const MEDIDAS: Record<Medida, { nome: string; unidade: string; explica: string }> = {
  n: { nome: 'Serviços', unidade: '', explica: 'serviços feitos' },
  h: { nome: 'Horas', unidade: ' h', explica: 'horas de máquina, da patrulha e do frete de insumos' },
  ha: { nome: 'Hectares', unidade: ' ha', explica: 'hectares feitos na grade' },
  l: { nome: 'Diesel', unidade: ' L', explica: 'litros de diesel, da patrulha e do frete de insumos' },
};

const num = (v: number | null | undefined) => Number(v) || 0;
const ehGrade = (t?: { nome: string; op: string | null }) => !!t && (t.op === 'grade' || (!t.op && t.nome.toLowerCase().includes('grade')));

export function preparar(d: DadosAnalises): Base {
  const feitos = d.servicos.map((x): Feito => {
    const tipo = d.tipos[x[4] ?? -1], categoria = tipo?.categoria ?? '';
    // Horas e diesel: patrulha e insumos. Hectares: só da grade. É a mesma regra de sempre da tela.
    const maquina = categoria === PATRULHA || categoria === INSUMOS;
    return {
      ano: num(x[0]), mes: num(x[1]) - 1, dia: num(x[2]), lugar: d.lugares[x[3] ?? -1]?.id ?? '', tipo: tipo?.id ?? '', categoria,
      quem: d.quem[x[5] ?? -1]?.id ?? '', produtor: num(x[6]), n: 1, h: maquina ? num(x[7]) : 0, ha: ehGrade(tipo) ? num(x[8]) : 0,
      l: maquina ? num(x[9]) : 0, litros: num(x[9]), t: num(x[10]), horasTodas: num(x[7]), areaToda: num(x[8]),
    };
  });
  const entregues = d.entregas.map((x): Entregue => ({
    ano: num(x[0]), mes: num(x[1]) - 1, dia: num(x[2]), lugar: d.lugares[x[3] ?? -1]?.id ?? '', produtor: num(x[4]), entrega: num(x[5]), tipo: d.tipos[x[6] ?? -1]?.id ?? '', q: num(x[7]),
  }));
  return {
    feitos, entregues, tecnicos: new Set(d.quem.filter((q) => q.tecnico).map((q) => q.id)),
    nomes: {
      lugar: new Map([['', 'Sem assentamento'], ...d.lugares.map((l) => [l.id, l.nome ?? 'Sem nome'] as [string, string])]),
      tipo: new Map([['', 'Sem tipo'], ...d.tipos.map((t) => [t.id, t.nome] as [string, string])]),
      quem: new Map([['', 'Sem operador anotado'], ...d.quem.map((q) => [q.id, q.nome ?? 'Sem nome'] as [string, string])]),
    },
  };
}

type Linha = { mes: number; dia: number; ano: number };
export const filtrar = (l: Feito[], ano: number, f: Filtro) => l.filter((x) => x.ano === ano && (f.mes === undefined || x.mes === f.mes) && (f.categoria === undefined || x.categoria === f.categoria)
  && (f.tipo === undefined || x.tipo === f.tipo) && (f.lugar === undefined || x.lugar === f.lugar) && (f.quem === undefined || x.quem === f.quem));
export const filtrarEntregues = (l: Entregue[], ano: number, f: Filtro) => l.filter((x) => x.ano === ano && (f.mes === undefined || x.mes === f.mes) && (f.lugar === undefined || x.lugar === f.lugar));
/** Entrega não tem serviço nem quem fez: com esses filtros ligados, o número dela não se aplica. */
export const entregasValem = (f: Filtro) => f.categoria === undefined && f.tipo === undefined && f.quem === undefined;

/**
 * No ano que ainda corre, o ano anterior só conta até o mesmo dia: comparar com o ano inteiro
 * faria todo começo de ano parecer uma queda.
 */
export const ateHoje = <T extends Linha>(l: T[], ano: number, hoje = new Date()) =>
  (ano !== hoje.getFullYear() ? l : l.filter((x) => x.mes < hoje.getMonth() || (x.mes === hoje.getMonth() && x.dia <= hoje.getDate())));

export const soma = (l: Feito[], m: Medida | 't' | 'litros') => l.reduce((t, x) => t + x[m], 0);
export const produtores = (l: { produtor: number }[]) => new Set(l.map((x) => x.produtor)).size;
export const contaEntregas = (l: Entregue[]) => new Set(l.map((x) => x.entrega)).size;
export function porMes<T extends { mes: number }>(l: T[], valor: (x: T) => number): number[] {
  const t = Array<number>(12).fill(0);
  l.forEach((x) => { t[x.mes] += valor(x); });
  return t;
}
/** Entregas por mês contam a entrega, não cada item dela. */
export const entregasPorMes = (l: Entregue[]) => MESES.map((_, m) => contaEntregas(l.filter((x) => x.mes === m)));

export interface ItemDaLista { id: string; nome: string; valor: number; antes: number | null }
/** Soma por lugar, serviço ou quem fez, do maior para o menor, com o valor do ano anterior ao lado. */
export function ranking<T extends object>(agora: T[], antes: T[] | null, chave: (x: T) => string, valor: (x: T) => number, nomes: Map<string, string>): ItemDaLista[] {
  const m = new Map<string, [number, number]>();
  const junta = (l: T[], i: 0 | 1) => l.forEach((x) => { const k = chave(x), v = m.get(k) ?? [0, 0]; v[i] += valor(x); m.set(k, v); });
  junta(agora, 0); if (antes) junta(antes, 1);
  return [...m].filter(([, v]) => v[0] || v[1]).map(([id, v]) => ({ id, nome: nomes.get(id) ?? 'Sem nome', valor: v[0], antes: antes ? v[1] : null }))
    .sort((a, b) => b.valor - a.valor || (b.antes ?? 0) - (a.antes ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export interface QuemFez { id: string; nome: string; servicos: number; dias: number; porDia: number }
/** Quantos serviços cada um fez e em quantos dias diferentes. Os sem operador ficam no fim. */
export function quemFez(l: Feito[], nomes: Map<string, string>): QuemFez[] {
  const m = new Map<string, { n: number; dias: Set<number> }>();
  l.forEach((x) => { const v = m.get(x.quem) ?? { n: 0, dias: new Set() }; v.n++; v.dias.add(x.mes * 100 + x.dia); m.set(x.quem, v); });
  return [...m].map(([id, v]) => ({ id, nome: nomes.get(id) ?? 'Sem nome', servicos: v.n, dias: v.dias.size, porDia: v.n / v.dias.size }))
    .sort((a, b) => Number(!a.id) - Number(!b.id) || b.servicos - a.servicos || a.nome.localeCompare(b.nome, 'pt-BR'));
}

/** Tom do quadradinho, de 0 (menos) a 4 (mais). */
export const tom = (v: number, maior: number) => Math.min(4, Math.max(0, Math.ceil((v / (maior || 1)) * 5) - 1));

export const inteiro = (v: number) => Math.round(v).toLocaleString('pt-BR');
export const umaCasa = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Hectares e toneladas pequenos mostram uma casa: 0,5 ha não vira 1. */
export const quantia = (v: number, m: Medida | 't' = 'n') => (m === 'n' || Number.isInteger(v) || v >= 100 ? inteiro(v) : umaCasa(v));
export const comUnidade = (v: number, m: Medida) => `${quantia(v, m)}${MEDIDAS[m].unidade}`;
const nomeMes = (m: number) => MESES[m][0].toUpperCase() + MESES[m].slice(1);

/** "Em 2025 foram 110. 40% a mais." No ano que corre, diz que a conta vai até a mesma data. */
export function comparar(agora: number, antes: number, ano: number, m: Medida = 'n', hoje = new Date()): string {
  const corre = ano === hoje.getFullYear(), quando = corre ? `Em ${ano - 1}, até esta mesma data,` : `Em ${ano - 1}`;
  if (!antes) return `${quando} não houve.`;
  const p = Math.round((agora / antes - 1) * 100);
  const foi = agora === antes ? 'Ficou igual.' : p > 200 ? `Agora é ${umaCasa(agora / antes)} vezes isso.` : p > 0 ? `${p}% a mais.` : p < 0 ? `${-p}% a menos.` : 'Quase igual.';
  return `${quando} ${antes === 1 && m === 'n' ? 'foi' : 'foram'} ${comUnidade(antes, m)}. ${foi}`;
}

/** A diferença em poucas letras, para caber em um quadro. Sem ano anterior não há o que comparar. */
export function diferenca(agora: number, antes: number): { texto: string; sentido: -1 | 0 | 1 } | null {
  if (!antes) return null;
  const p = Math.round((agora / antes - 1) * 100), sentido = p > 0 ? 1 : p < 0 ? -1 : 0;
  return { sentido, texto: agora === antes ? 'Igual' : p > 200 ? `${umaCasa(agora / antes)} vezes` : p ? `${Math.abs(p)}% a ${p > 0 ? 'mais' : 'menos'}` : 'Quase igual' };
}

export function nomeDoFiltro(chave: keyof Filtro, f: Filtro, nomes: Base['nomes'], categorias: Record<string, string>): string {
  if (chave === 'mes') return nomeMes(f.mes!);
  if (chave === 'categoria') return categorias[f.categoria!] ?? f.categoria!;
  return nomes[chave].get(f[chave]!) ?? 'Sem nome';
}
export const chaves = (f: Filtro) => (Object.keys(f) as (keyof Filtro)[]).filter((k) => f[k] !== undefined);

/** Endereço da lista de Atendimentos com os mesmos filtros: a quantidade lá é a mesma daqui. */
export function linkAtendimentos(ano: number, f: Filtro): string {
  const q = new URLSearchParams({ tab: 'archived', ano: String(ano) });
  if (f.mes !== undefined) q.set('mes', String(f.mes + 1));
  if (f.categoria) q.set('category', f.categoria);
  if (f.tipo) q.set('tipo', f.tipo);
  if (f.lugar) q.set('assentamento', f.lugar);
  if (f.quem !== undefined) q.set('operador', f.quem || 'ninguem');
  return `/services?${q}`;
}
export function linkEntregas(ano: number, f: Filtro): string {
  const q = new URLSearchParams({ aba: 'realizadas', ano: String(ano) });
  if (f.mes !== undefined) q.set('mes', String(f.mes + 1));
  if (f.lugar) q.set('assentamento', f.lugar);
  return `/deliveries?${q}`;
}

const DIA = 864e5;
/** Dias com máquina parada. A que ainda está na oficina conta até agora. */
export function diasParados(m: { inicio: string; fim: string | null }, hoje = new Date()): number {
  const i = Date.parse(m.inicio), f = m.fim ? Date.parse(m.fim) : hoje.getTime();
  return Number.isFinite(i) && Number.isFinite(f) && f > i ? (f - i) / DIA : 0;
}
export const tempoParado = (dias: number) => (dias * 24 < 1 ? 'menos de 1 hora' : dias < 1 ? `${inteiro(dias * 24)} ${Math.round(dias * 24) === 1 ? 'hora' : 'horas'}` : `${dias < 10 && !Number.isInteger(Math.round(dias * 10) / 10) ? umaCasa(dias) : inteiro(dias)} ${Math.round(dias * 10) === 10 ? 'dia' : 'dias'}`);

/** Quem está na frente; nulo quando há empate, para a tela não afirmar o que não é. */
export const primeiro = (l: ItemDaLista[]) => (l.length > 1 && l[0].valor > 0 && l[0].valor > l[1].valor ? l[0] : null);

/** A frase que abre o gráfico: o que ele mostra de mais importante. */
export function manchete(l: { nome: string; valor: number }[], m: Medida, mensal: boolean): string {
  const o = [...l].filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor);
  if (!o.length) return 'Nada registrado com essa escolha';
  const quanto = (v: number) => (m === 'n' ? `${inteiro(v)} ${v === 1 ? 'serviço' : 'serviços'}` : comUnidade(v, m)), top = o.filter((x) => x.valor === o[0].valor);
  const inicio = (t: string) => t[0].toUpperCase() + t.slice(1);
  if (o.length === 1) return mensal ? `Tudo em ${o[0].nome}: ${quanto(o[0].valor)}` : `${o[0].nome}: ${quanto(o[0].valor)}`;
  if (top.length === 1) return mensal ? `${inicio(o[0].nome)} foi o mês mais forte, com ${quanto(o[0].valor)}` : `${o[0].nome} vem primeiro, com ${quanto(o[0].valor)}`;
  if (top.length === 2) return mensal ? `${inicio(top[0].nome)} e ${top[1].nome} foram os meses mais fortes, com ${quanto(o[0].valor)} cada` : `${top[0].nome} e ${top[1].nome} vêm primeiro, com ${quanto(o[0].valor)} cada`;
  return mensal ? 'Os meses ficaram parecidos' : 'Vários serviços ficaram empatados';
}
