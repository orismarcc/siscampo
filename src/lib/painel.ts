/** Regras de apresentação do Painel. Os números vêm prontos do banco (painel_resumo). */

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Mês mostrado em destaque: o atual; em outro ano, dezembro. De 0 a 11. */
export const mesEmDestaque = (ano: number, hoje = new Date()) => (ano === hoje.getFullYear() ? hoje.getMonth() : 11);

/** "desde 7h40" quando começou hoje; senão, "desde 23/12". */
export function desde(inicio: string | null | undefined, hoje = new Date()): string {
  if (!inicio) return '';
  const d = new Date(inicio.replace(' ', 'T'));
  if (isNaN(d.getTime())) return '';
  const dois = (n: number) => String(n).padStart(2, '0');
  return d.toDateString() === hoje.toDateString() ? `desde ${d.getHours()}h${dois(d.getMinutes())}` : `desde ${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
}

export interface FilaDoOperador { id: string; nome: string; itens: any[] }

/**
 * Quem está no campo: em execução, a fila de cada operador e os ativos com a fila vazia.
 * Dentro da fila, quem tem data marcada vem antes; os demais seguem a ordem arrastada.
 */
export function quemEstaNoCampo(servicos: any[], operadores: { id: string; name: string; is_active: boolean }[]) {
  const nomes = new Map(operadores.map((o) => [o.id, o.name]));
  const execucao = servicos.filter((s) => s.status === 'in_progress');
  const filas = new Map<string, FilaDoOperador>();
  for (const s of servicos) {
    if (s.status !== 'proximo') continue;
    const id = s.operator_id ?? '';
    if (!filas.has(id)) filas.set(id, { id, nome: id ? nomes.get(id) ?? s.operador?.name ?? 'Operador' : 'Sem operador', itens: [] });
    filas.get(id)!.itens.push(s);
  }
  const data = (s: any) => s.appointment_date ?? '9999';
  for (const f of filas.values()) {
    f.itens.sort((a, b) => data(a).localeCompare(data(b)) || (a.position ?? 999999) - (b.position ?? 999999)
      || String(a.scheduled_date).localeCompare(String(b.scheduled_date)));
  }
  const ocupados = new Set(servicos.map((s) => s.operator_id));
  return {
    execucao,
    filas: [...filas.values()].sort((a, b) => Number(!a.id) - Number(!b.id) || a.nome.localeCompare(b.nome, 'pt-BR')),
    livres: operadores.filter((o) => o.is_active && !ocupados.has(o.id)).map((o) => o.name).sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}
