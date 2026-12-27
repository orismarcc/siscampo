import { diaDeHoje } from '@/lib/dams';
import { detectDocType, isValidDocument, onlyDigits } from '@/lib/documents';
import { normalizeText } from '@/lib/text';

export const TIPOS = ['Nota Fiscal', 'Boleto GTA', 'Declaração de Posse', 'Outros'] as const;
export type Tipo = typeof TIPOS[number];
export type PorTipo = Partial<Record<string, number>>;

export interface Achado { id: string; nome: string; lugar: string | null; ultima: string | null; no_dia: string[] }
export interface Achados { total: number; pessoas: Achado[] }
export interface Atendimento { id: string; pessoa: string; nome: string; lugar: string | null; tipo: string; dia: string; nota: string | null; criado: string | null }
export interface Lista { total: number; pessoas: number; achados: number; tipos: PorTipo; itens: Atendimento[] }
export interface Semana { dias: { dia: string; n: number }[]; anterior: string | null }
export interface MesDoAno { mes: number; n: number; antes: number; folhas: number }
export interface Ano { total: number; pessoas: number; tipos: PorTipo; meses: MesDoAno[]; anos: number[] }
export interface Ficha { id: string; nome: string; telefone: string | null; assentamento: string | null; localidade: string | null; documento: { tipo: string; final: string } | null; produtor: string | null; total: number; tipos: PorTipo; itens: Omit<Atendimento, 'pessoa' | 'nome' | 'lugar'>[] }
/** O que se guarda de um atendimento. */
export interface Registro { tipo: string; dia: string; quantas: number; nota: string }
/** `ja`: quantos iguais a pessoa já tinha no dia. Sem `ids`, nada foi gravado. */
export interface Resposta { ids: string[]; ja: number }

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], meioDia = (d: string) => new Date(`${d}T12:00`);
export const somaDias = (d: string, n: number) => { const x = meioDia(d); x.setDate(x.getDate() + n); return diaDeHoje(x); };
export const diaDaSemana = (d: string) => SEMANA[meioDia(d).getDay()];
export const diaValido = (d: string, hoje = diaDeHoje()) => /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(meioDia(d).getTime()) && diaDeHoje(meioDia(d)) === d && d <= hoje;
export const mesValido = (m: string, hoje = diaDeHoje()) => diaValido(`${m}-01`, hoje);
export const nomeDoMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} de ${m.slice(0, 4)}`;
export const fimDoMes = (m: string) => diaDeHoje(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0, 12));
export const quantos = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

/** Segunda a sexta. O fim de semana só entra se teve atendimento, se é hoje ou se é o dia escolhido. */
export const diasVisiveis = (s: Semana['dias'], escolhido: string, hoje = diaDeHoje()) => s.filter((d, i) => i < 5 || d.n > 0 || d.dia === hoje || d.dia === escolhido);

/** A hora do registro, só quando ele foi feito no próprio dia. Lista passada depois não tem hora. */
export function horaDo(a: { dia: string; criado: string | null }): string {
  if (!a.criado) return '';
  const d = new Date(a.criado);
  return diaDeHoje(d) === a.dia ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
}

/** As partes da barra, na ordem fixa dos serviços. A cor é do serviço. */
export const partesDosTipos = (t: PorTipo) => TIPOS.map((nome, cor) => ({ nome, cor, valor: t[nome] ?? 0 })).filter((p) => p.valor > 0);

/** Meses já fechados, com atendimento e sem a folha assinada. */
export const mesesSemFolha = (ano: number, meses: MesDoAno[], hoje = diaDeHoje()) => meses.filter((m) => m.n > 0 && !m.folhas && `${ano}-${String(m.mes).padStart(2, '0')}` < hoje.slice(0, 7));

/** Quem entra ao apertar Enter: o primeiro, se não houver outra pessoa com o mesmo nome. */
export function escolhidoNoEnter(l: Achado[]): Achado | null {
  return l[0] && !(l[1] && normalizeText(l[1].nome) === normalizeText(l[0].nome)) ? l[0] : null;
}

export interface DadosDaPessoa { name: string; cpf: string | null; phone: string | null; settlement_id: string | null; location: string | null }
/** O que falta no cadastro. Documento antigo que não foi mexido passa, mesmo incompleto. */
export function erroNaPessoa(p: DadosDaPessoa, antes?: DadosDaPessoa | null): string | null {
  if (!p.name.trim()) return 'Informe o nome.';
  if (antes && onlyDigits(p.cpf ?? '') === onlyDigits(antes.cpf ?? '')) return null;
  if (!onlyDigits(p.cpf ?? '')) return 'Informe o CPF ou CNPJ.';
  return isValidDocument(p.cpf ?? '') ? null : `Confira o ${detectDocType(p.cpf) === 'cnpj' ? 'CNPJ' : 'CPF'}: algum número está errado.`;
}
