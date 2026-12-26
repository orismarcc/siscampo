/** Regras do Calendário: em que dia cada atendimento aparece e o que se diz de cada dia. */
export type Tipo = 'feito' | 'execucao' | 'marcado' | 'novo';
export const TIPOS: Tipo[] = ['feito', 'execucao', 'marcado', 'novo'];
export const NOMES: Record<Tipo, { grupo: string; um: string }> = {
  feito: { grupo: 'Feitos', um: 'Finalizado' }, execucao: { grupo: 'Em execução', um: 'Em execução' },
  marcado: { grupo: 'Marcados', um: 'Marcado' }, novo: { grupo: 'Pedidos novos', um: 'Pedido novo' },
};

const dois = (n: number) => String(n).padStart(2, '0');
export const chaveDoDia = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
/** Dia local de um horário do banco; data sem hora já é o próprio dia. */
export const diaDe = (v: string) => (v.length <= 10 ? v : chaveDoDia(new Date(v.replace(' ', 'T'))));
export const lerDia = (dia: string) => new Date(`${dia}T12:00:00`);

/** "2026-12" quando é um mês de verdade; senão, o mês de hoje. */
export const mesValido = (v: string | null, hoje = new Date()) => (v && /^20\d\d-(0[1-9]|1[0-2])$/.test(v) ? v : chaveDoDia(hoje).slice(0, 7));
export function outroMes(mes: string, passo: number): string {
  const [a, m] = mes.split('-').map(Number);
  return chaveDoDia(new Date(a, m - 1 + passo, 1)).slice(0, 7);
}
/** Os dias do mês e quantas casas vazias vêm antes, com a semana começando na segunda. */
export function diasDoMes(mes: string): { vazias: number; dias: string[] } {
  const [a, m] = mes.split('-').map(Number);
  return { vazias: (new Date(a, m - 1, 1).getDay() + 6) % 7, dias: Array.from({ length: new Date(a, m, 0).getDate() }, (_, i) => `${mes}-${dois(i + 1)}`) };
}

export interface DadosDoMes { feito: any[]; execucao: any[]; marcado: any[]; novo: any[] }
export type Dia = Record<Tipo, any[]>;
/** Cada atendimento no seu dia. O que está em execução aparece hoje, que é quando está acontecendo. */
export function porDia(dados: DadosDoMes, hoje = new Date()): Map<string, Dia> {
  const dias = new Map<string, Dia>();
  const por = (tipo: Tipo, v: string | null | undefined, s: any) => {
    if (!v) return;
    const k = diaDe(v);
    if (!dias.has(k)) dias.set(k, { feito: [], execucao: [], marcado: [], novo: [] });
    dias.get(k)![tipo].push(s);
  };
  dados.feito.forEach((s) => por('feito', s.completed_at, s));
  dados.execucao.forEach((s) => por('execucao', chaveDoDia(hoje), s));
  dados.marcado.forEach((s) => por('marcado', s.appointment_date, s));
  dados.novo.forEach((s) => por('novo', s.created_at, s));
  const nome = (s: any) => s.producers?.name ?? '';
  dias.forEach((d) => TIPOS.forEach((t) => d[t].sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR'))));
  return dias;
}

const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
export const quemFaz = (s: any): string | null => s.operador?.name ?? s.responsible_technicians?.name ?? null;
/** O dia em uma frase: "3 serviços feitos por 2 pessoas, 1 pedido novo". */
export function fraseDoDia(d: Dia | undefined, dia: string, hoje = new Date()): string {
  const agora = chaveDoDia(hoje), partes: string[] = [];
  if (d?.feito.length) {
    const pessoas = new Set(d.feito.map(quemFaz).filter(Boolean)).size;
    partes.push(contar(d.feito.length, 'serviço feito', 'serviços feitos') + (pessoas > 1 ? ` por ${pessoas} pessoas` : ''));
  }
  if (d?.execucao.length) partes.push(`${d.execucao.length} em execução`);
  if (d?.marcado.length) partes.push(dia < agora ? contar(d.marcado.length, 'marcado que não foi feito', 'marcados que não foram feitos') : contar(d.marcado.length, 'marcado', 'marcados'));
  if (d?.novo.length) partes.push(contar(d.novo.length, 'pedido novo', 'pedidos novos'));
  return partes.join(', ') || (dia >= agora ? 'Nada marcado' : 'Nada registrado');
}
/** "Hoje", "Ontem", "Amanhã" ou o dia da semana. */
export function nomeDoDia(dia: string, hoje = new Date()): string {
  const passos = Math.round((lerDia(dia).getTime() - lerDia(chaveDoDia(hoje)).getTime()) / 864e5);
  const perto = { '-1': 'Ontem', 0: 'Hoje', 1: 'Amanhã' }[passos];
  if (perto) return perto;
  const n = lerDia(dia).toLocaleDateString('pt-BR', { weekday: 'long' });
  return n[0].toUpperCase() + n.slice(1);
}
/** De 0 (nada) a 3 (perto do dia mais cheio do mês). Um atendimento só nunca fica na cor mais forte. */
export const intensidade = (n: number, maior: number) => (n ? Math.ceil((n / Math.max(3, maior)) * 3) : 0);
/** Há quantos dias espera; nulo quando a data foi digitada errada (ano 0026, por exemplo). */
export const esperaCerta = (dias: number) => (dias < 3650 ? dias : null);
