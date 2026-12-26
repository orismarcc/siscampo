import { describe, expect, it, vi } from 'vitest';
import { semMudarDepois, soOQueMudou } from './edicaoAtendimento';

const antes = { status: 'pending', completed_at: null, dam_paid: false, dam_issued: null, worked_hours: null, worked_area: 2.5, notes: 'a', operator_id: 'op', scheduled_date: '2026-12-01' };

describe('soOQueMudou', () => {
  it('quem só muda a observação não leva junto situação, finalização nem pagamento', () => {
    expect(soOQueMudou(antes, { ...antes, dam_issued: false, notes: 'b' })).toEqual({ notes: 'b' });
  });
  it('vazio, zero e não são a mesma coisa; número e texto numérico também', () => {
    expect(soOQueMudou(antes, { worked_hours: 0, worked_area: '2.5' })).toEqual({});
  });
  it('apagar um valor é mudança', () => {
    expect(soOQueMudou(antes, { worked_area: null, operator_id: null })).toEqual({ worked_area: null, operator_id: null });
  });
  it('mantém a hora real da finalização quando o dia não mudou', () => {
    const a = { completed_at: '2026-12-10T18:42:07.123+00:00' };
    expect(soOQueMudou(a, { completed_at: '2026-12-10T12:00:00.000Z' })).toEqual({});
    expect(soOQueMudou(a, { completed_at: '2026-12-09T12:00:00.000Z' })).toHaveProperty('completed_at');
  });
  it('leva o que não existia no registro', () => {
    expect(soOQueMudou(antes, { created_at: '2026-01-01T12:00:00.000Z' })).toHaveProperty('created_at');
  });
});

describe('semMudarDepois', () => {
  const consulta = () => { const q: any = {}; q.eq = vi.fn(() => q); q.is = vi.fn(() => q); return q; };
  it('confere só os campos que vão ser gravados', () => {
    const q = consulta();
    semMudarDepois(q, { status: 'completed', completed_at: 'x' }, antes);
    expect(q.eq.mock.calls).toEqual([['status', 'pending']]);
    expect(q.is.mock.calls).toEqual([['completed_at', null]]);
  });
  it('não escreve observação, finalidade nem caminho de arquivo no endereço', () => {
    const q = consulta();
    semMudarDepois(q, { notes: 'b', purpose: 'c', dam_receipt_url: 'd', created_at: 'e' }, { notes: 'a', purpose: 'a', dam_receipt_url: 'a', created_at: 'a' });
    expect(q.eq).not.toHaveBeenCalled(); expect(q.is).not.toHaveBeenCalled();
  });
});
