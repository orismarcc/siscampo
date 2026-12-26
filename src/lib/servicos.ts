import { normalizeText, textIncludes } from '@/lib/text';

/** Os grupos de serviço, na ordem em que aparecem. O valor é o que fica gravado no banco. */
export const DEMAND_CATEGORIES = [
  { value: 'patrulha_mecanizada', label: 'Patrulha Mecanizada' },
  { value: 'assistencia_tecnica', label: 'Assistência Técnica' },
  { value: 'calcario', label: 'Logística do Calcário' },
  { value: 'logistica_insumos', label: 'Logística de Insumos' },
  { value: 'implementos_equipamentos', label: 'Implementos e Equipamentos' },
  { value: 'entregas', label: 'Entregas' },
];
export const OPERATION_TYPES = [{ value: 'grade', label: 'Grade' }, { value: 'pc', label: 'PC' }, { value: 'pa_carregadeira', label: 'Pá Carregadeira' }];

/** Um serviço com os números dele, como vem do banco (servicos_resumo). */
export interface Servico {
  id: string; nome: string; descricao: string | null; grupo: string | null; maquina: string | null;
  ligado: boolean; distancia: boolean; foto: string | null;
  feitos: number; esperando: number; execucao: number; horas: number | null; ultimo: string | null; operadores: string[]; em_uso: boolean;
}
export type Quadro = 'ligados' | 'esperando' | 'desligados';

export const nomeDoGrupo = (g: string | null) => DEMAND_CATEGORIES.find((c) => c.value === g)?.label ?? 'Sem grupo';
export const ehEntrega = (s: Pick<Servico, 'grupo'>) => s.grupo === 'entregas';
/** Entregas e assistência técnica não passam pelo operador de máquina. */
export const usaOperador = (s: Pick<Servico, 'grupo'>) => !ehEntrega(s) && s.grupo !== 'assistencia_tecnica';
export const semOperador = (s: Servico) => s.esperando > 0 && !s.operadores.length && usaOperador(s);

const NO_QUADRO: Record<Quadro, (s: Servico) => boolean> = { ligados: (s) => s.ligado, esperando: (s) => s.esperando > 0, desligados: (s) => !s.ligado };
export const contar = (l: Servico[], q: Quadro | null) => (q ? l.filter(NO_QUADRO[q]).length : l.length);

/** Os serviços do quadro e da busca, separados por grupo. */
export function agrupar(l: Servico[], q: Quadro | null, busca: string): { grupo: string; itens: Servico[] }[] {
  const vistos = l.filter((s) => (!q || NO_QUADRO[q](s)) && textIncludes(s.nome, busca.trim())), conhecidos = DEMAND_CATEGORIES.map((c) => c.value);
  // O mais usado vem primeiro. Ligar ou desligar não muda o cartão de lugar.
  const ordem = (a: Servico, b: Servico) => b.feitos + b.esperando - a.feitos - a.esperando || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
  return [...conhecidos, null].map((g) => ({ grupo: nomeDoGrupo(g), itens: vistos.filter((s) => (g ? s.grupo === g : !conhecidos.includes(s.grupo ?? ''))).sort(ordem) })).filter((x) => x.itens.length);
}

export type Figura = 'pc' | 'grade' | 'pa' | 'retro' | 'rocadeira' | 'planta' | 'furo' | 'furador' | 'calcario' | 'carga' | 'tecnica' | 'projeto' | 'muda' | 'acai' | 'banana' | 'cupuacu' | 'limao' | 'ponka' | 'peixe' | 'leite' | 'ave' | 'poco' | 'trator' | 'caixa';
const PELO_NOME: [RegExp, Figura][] = [
  [/rocad/, 'rocadeira'], [/plantad|semead/, 'planta'], [/poco/, 'poco'], [/furador/, 'furador'], [/perfur|furad/, 'furo'], [/calcar/, 'calcario'], [/projeto/, 'projeto'], [/muda.*acai/, 'acai'], [/muda.*banan/, 'banana'], [/muda.*cupua/, 'cupuacu'], [/muda.*lim(ao|oes)/, 'limao'], [/muda.*(ponka|laranj|mexeric|tangerin)/, 'ponka'], [/muda/, 'muda'], [/alevin|peixe/, 'peixe'],
  [/ordenh|leite/, 'leite'], [/pint(ai|inh)|frango|galinha/, 'ave'], [/retinha|retroesc/, 'retro'], [/carregadeira/, 'pa'], [/escavad/, 'pc'], [/grade|gradag/, 'grade'],
];
const PELA_MAQUINA: Record<string, Figura> = { pc: 'pc', grade: 'grade', pa_carregadeira: 'pa' };
const PELO_GRUPO: Record<string, Figura> = { assistencia_tecnica: 'tecnica', calcario: 'calcario', logistica_insumos: 'carga', entregas: 'caixa' };
/** A foto de exemplo que vem com o sistema (public/servicos). A origem de cada uma está em public/servicos/ORIGEM.md. */
export const fotoDeExemplo = (f: Figura) => `/servicos/${f === 'caixa' ? 'muda' : f === 'projeto' ? 'tecnica' : f}.jpg`;
/** Fotos de uso livre que pedem o nome do autor. As outras não pedem. */
export const CREDITOS: Partial<Record<Figura, string>> = { cupuacu: 'Foto: Kristof Zyskowski e Yulia Bereshpolova, CC BY 2.0' };
/** O que ilustra o serviço: pela máquina, depois pelo nome, depois pelo grupo. */
export function figura(s: Pick<Servico, 'nome' | 'grupo' | 'maquina'>): Figura {
  const nome = normalizeText(s.nome);
  return PELA_MAQUINA[s.maquina ?? ''] ?? PELO_NOME.find(([r]) => r.test(nome))?.[1] ?? PELO_GRUPO[s.grupo ?? ''] ?? 'trator';
}

// ─── Combustível ────────────────────────────────────────────────────────────
export const COMBUSTIVEIS = ['Gasolina', 'Gasolina Aditivada', 'Álcool', 'Diesel', 'Diesel S10', 'Diesel Aditivado', 'GNV', 'QAV', 'Arla 32'];
/** Cada combustível tem sempre a mesma cor; os menos usados dividem o cinza. */
export const PRINCIPAIS = ['Diesel S10', 'Diesel', 'Gasolina'];
export interface Registro { id: string; fuel_type: string; reference_month: string; liters: number }
export interface MesDoAno { mes: number; tem: boolean; total: number; partes: number[]; antes: number }

const doMes = (r: Registro) => [Number(r.reference_month.slice(0, 4)), Number(r.reference_month.slice(5, 7)) - 1];
const somar = (l: Registro[]) => l.reduce((t, r) => t + (Number(r.liters) || 0), 0);
/** Janeiro a dezembro: os três principais, os outros juntos e o total do ano anterior. */
export function mesesDoAno(rs: Registro[], ano: number): MesDoAno[] {
  return Array.from({ length: 12 }, (_, mes) => {
    const l = rs.filter((r) => { const [a, m] = doMes(r); return a === ano && m === mes; });
    return { mes, tem: l.length > 0, total: somar(l), antes: somar(rs.filter((r) => { const [a, m] = doMes(r); return a === ano - 1 && m === mes; })),
      partes: [...PRINCIPAIS.map((n) => somar(l.filter((r) => r.fuel_type === n))), somar(l.filter((r) => !PRINCIPAIS.includes(r.fuel_type)))] };
  });
}
/** Quanto foi de cada combustível no ano: os principais sempre, os outros quando houver. */
export function totaisDoAno(rs: Registro[], ano: number): { nome: string; litros: number; cor: number }[] {
  const l = rs.filter((r) => doMes(r)[0] === ano), outros = [...new Set(l.map((r) => r.fuel_type))].filter((n) => !PRINCIPAIS.includes(n)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return [...PRINCIPAIS, ...outros].map((nome) => ({ nome, litros: somar(l.filter((r) => r.fuel_type === nome)), cor: Math.max(0, PRINCIPAIS.indexOf(nome)) + (PRINCIPAIS.includes(nome) ? 0 : PRINCIPAIS.length) }));
}
export const litros = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** Lê "1.300", "1300,5" ou "1300.5". Vazio é null; o que não for número é NaN. */
export function lerLitros(texto: string): number | null {
  const t = texto.replace(/\s|litros?|l$/gi, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) || /^\d+(,\d{1,2})?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return /^\d+\.\d{1,2}$/.test(t) ? Number(t) : NaN;
}
