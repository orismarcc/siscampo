import { describe, expect, it } from 'vitest';
import { desde, mesEmDestaque, quemEstaNoCampo } from './painel';

describe('painel', () => {
  it('destaca o mês atual e, em outro ano, dezembro', () => {
    const hoje = new Date(2026, 2, 5);
    expect([mesEmDestaque(2026, hoje), mesEmDestaque(2025, hoje)]).toEqual([2, 11]);
  });
  it('mostra a hora de quem começou hoje e o dia dos outros', () => {
    const hoje = new Date(2026, 11, 24, 15);
    expect(desde(new Date(2026, 11, 24, 7, 5).toISOString(), hoje)).toBe('desde 7h05');
    expect(desde(new Date(2026, 11, 3, 7, 5).toISOString(), hoje)).toBe('desde 03/12');
    expect([desde(null, hoje), desde('x', hoje)]).toEqual(['', '']);
  });
  it('separa execução, filas em ordem e operadores com a fila vazia', () => {
    const ops = [{ id: 'a', name: 'Zeca', is_active: true }, { id: 'b', name: 'Ana', is_active: true }, { id: 'c', name: 'Bia', is_active: true }, { id: 'd', name: 'Fora', is_active: false }];
    const s = (id: string, operator_id: string | null, resto: object = {}) => ({ id, operator_id, status: 'proximo', scheduled_date: '2026-01-01', ...resto });
    const r = quemEstaNoCampo([s('1', 'a', { position: 2 }), s('2', 'a', { position: 1 }), s('3', 'a', { appointment_date: '2026-02-01', position: 9 }), s('4', null), s('5', 'b', { status: 'in_progress' })], ops);
    expect(r.execucao.map((x) => x.id)).toEqual(['5']);
    expect(r.filas.map((f) => [f.nome, f.itens.map((x) => x.id).join('')])).toEqual([['Zeca', '321'], ['Sem operador', '4']]);
    expect(r.livres).toEqual(['Bia']);
  });
});
