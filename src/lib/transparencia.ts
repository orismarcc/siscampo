import type { TransparenciaResumo } from '@/hooks/useSupabaseData';
import { figura } from '@/lib/servicos';

/** Portal da Transparência: o que a página pública escreve. Só somas; nada aqui identifica alguém. */
export const nf = (v: number, casas = 0) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: casas });
export const contagem = (n: number, um: string, varios: string) => `${nf(n)} ${n === 1 ? um : varios}`;
/** "26% do total", sem chamar de 0% o que existe. */
export function parte(v: number, total: number) { const p = total > 0 ? (v / total) * 100 : 0; return p > 0 && p < 1 ? 'menos de 1%' : `${nf(p)}%`; }

const EXPLICA: Partial<Record<ReturnType<typeof figura>, string>> = {
  grade: 'Preparo da terra para o plantio.', pc: 'Escavadeira: represas, valas e limpeza de área.', pa: 'Carga e movimentação de terra e outros materiais.', retro: 'Escavação e carga em serviços menores.', rocadeira: 'Limpeza de pasto e de área.', planta: 'Plantio com máquina.',
  furo: 'Furos no solo com máquina.', furador: 'Furos no solo, para cercas e mudas.', calcario: 'Transporte do calcário, que corrige o solo.', carga: 'Carga e descarga de insumos para a produção.', tecnica: 'Visita e orientação técnica na propriedade.',
};
export const explicaServico = (nome: string) => EXPLICA[figura({ nome, grupo: nome.toLowerCase().includes('assist') ? 'assistencia_tecnica' : null, maquina: /^pc$/i.test(nome.trim()) ? 'pc' : null })] ?? '';
export const nomeDoServico = (nome: string) => (/^pc$/i.test(nome.trim()) ? 'Escavadeira (PC)' : nome);
/** O banco junta os lugares com menos de 3 produtores atendidos. */
export const nomeDoLugar = (nome: string) => (/^Outros/.test(nome) ? 'Outros lugares' : nome);

export const meses = (d: TransparenciaResumo, campo: 'atendimentos' | 'horas') => { const m = Array<number>(12).fill(0); for (const x of d.por_mes) m[x.mes - 1] = Number(x[campo]); return m; };
export const temNumeros = (d?: TransparenciaResumo) => !!d && d.totais.atendimentos > 0;

/** O ano que abre primeiro: o mais novo que já tem atendimento. Em janeiro, enquanto não há nada, é o anterior. `null` enquanto não dá para saber. */
export function anoInicial(anos: number[], consultas: { data?: TransparenciaResumo; isPending: boolean }[]): number | null {
  for (let i = 0; i < anos.length; i++) { if (consultas[i].isPending) return null; if (!consultas[i].data) return anos[i]; if (temNumeros(consultas[i].data)) return anos[i]; }
  return anos[0];
}
