import { describe, expect, it } from 'vitest';
import { apareceNoExercicio } from './analyticsUtils';

const s = (status: string, scheduled_date: string, completed_at: string | null = null) => ({ status, scheduled_date, completed_at });

describe('apareceNoExercicio', () => {
  it.each(['pending', 'proximo', 'in_progress'])('aberto (%s) de 2026 continua aparecendo em 2027', (status) => {
    expect(apareceNoExercicio(s(status, '2026-08-10'), 2026)).toBe(true);
    expect(apareceNoExercicio(s(status, '2026-08-10'), 2027)).toBe(true);
    expect(apareceNoExercicio(s(status, '2026-08-10'), 2025)).toBe(false);
  });
  it('finalizado só conta no ano em que foi finalizado', () => {
    const f = s('completed', '2026-12-20', '2027-01-05T12:00:00Z');
    expect(apareceNoExercicio(f, 2026)).toBe(false);
    expect(apareceNoExercicio(f, 2027)).toBe(true);
    expect(apareceNoExercicio(f, 2028)).toBe(false);
  });
  it('cancelado fica no ano dele', () => {
    expect(apareceNoExercicio(s('cancelled', '2026-08-10'), 2026)).toBe(true);
    expect(apareceNoExercicio(s('cancelled', '2026-08-10'), 2027)).toBe(false);
  });
  it('sem data nenhuma não aparece em ano nenhum', () => {
    expect(apareceNoExercicio({ status: 'pending' }, 2027)).toBe(false);
  });
});
