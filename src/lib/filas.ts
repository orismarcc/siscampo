/** Regras da tela Atendimentos por operador. Os prontos e os operadores vêm do banco (fila_dos_operadores). */

export interface Pronto {
  id: string; operador: string | null; situacao: 'pending' | 'proximo' | 'in_progress'; produtor: string;
  tipo_id: string | null; tipo: string | null; grupo: string | null; maquina: string | null; foto: string | null;
  lugar_id: string | null; lugar: string | null; pedido: string | null; pago: 'dam' | 'posto' | null; pago_em: string | null; lat: number | null; lng: number | null;
}
export interface TipoDoOperador { id: string; nome: string; grupo: string | null; maquina: string | null; foto: string | null }
export interface Operador { id: string; nome: string; ativo: boolean; recebe: boolean; feitos: number; ultimo: string | null; tipos: TipoDoOperador[]; lugares: string[] }
export interface Filas { ano: number; operadores: Operador[]; itens: Pronto[] }

/** Como cada atendimento estava antes de passar; serve para desfazer. */
export interface Antes { id: string; operador: string | null; maquina: string | null; situacao?: string }

export const SEM = 'sem';
export const daFila = (d: Filas, quem: string) => d.itens.filter((i) => (i.operador ?? SEM) === quem);
export const semQuem = (d: Filas) => { const ativos = new Set(d.operadores.filter((o) => o.ativo).map((o) => o.id)); return d.itens.filter((i) => !i.operador || !ativos.has(i.operador)); };
export const prontos = (n: number) => (n ? `${n} ${n === 1 ? 'pronto' : 'prontos'}` : 'fila vazia');
export const iniciais = (nome: string) => { const p = nome.trim().split(/\s+/); return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase() || '?'; };
export const situacao = (i: Pronto) => (i.situacao === 'in_progress' ? { tom: 'execucao', nome: 'Em execução' } : i.situacao === 'proximo' ? { tom: 'proximo', nome: 'Próximo' } : { tom: 'pago', nome: i.pago === 'posto' ? 'Pago no posto' : 'Já pagou' });

/** Por assentamento, em ordem alfabética; sem assentamento, no fim. */
export function porLugar(l: Pronto[]): { id: string; nome: string; itens: Pronto[] }[] {
  const m = new Map<string, { id: string; nome: string; itens: Pronto[] }>();
  l.forEach((i) => { const id = i.lugar_id ?? ''; if (!m.has(id)) m.set(id, { id, nome: i.lugar ?? 'Sem assentamento', itens: [] }); m.get(id)!.itens.push(i); });
  return [...m.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export interface Opcao { o: Operador; naFila: number; atende: number; naoFaz: string | null }
/** Quem pode receber os marcados: primeiro quem faz tudo, depois quem já atende mais desses lugares, depois quem tem menos na fila. Cadastro sem serviços = faz todos. */
export function quemPodeIr(d: Filas, marcados: Pronto[]): Opcao[] {
  return d.operadores.filter((o) => o.recebe).map((o) => ({
    o, naFila: daFila(d, o.id).length, atende: marcados.filter((i) => i.lugar_id && o.lugares.includes(i.lugar_id)).length,
    naoFaz: o.tipos.length ? (() => { const x = marcados.find((i) => !o.tipos.some((t) => t.id === i.tipo_id)); return x ? x.tipo ?? 'este serviço' : null; })() : null,
  })).sort((a, b) => Number(!!a.naoFaz) - Number(!!b.naoFaz) || b.atende - a.atende || a.naFila - b.naFila || a.o.nome.localeCompare(b.o.nome, 'pt-BR'));
}

/** O texto que vai para o operador: nome, assentamento e serviço. Sem CPF, telefone nem valores. */
export const textoDaLista = (o: Operador, l: Pronto[]) => [`Atendimentos de ${o.nome} (${l.length})`, '', ...l.map((i, n) => `${n + 1}. ${[i.produtor, i.lugar, i.tipo].filter(Boolean).join(', ')}${i.situacao === 'pending' ? '' : ` (${situacao(i).nome.toLowerCase()})`}`)].join('\n');
