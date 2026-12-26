import { describe, it, expect } from 'vitest';
import { damEmRevisao, valorDamArrecadado, valorRestituido } from './damUtils';

describe('valorDamArrecadado (restituição da DAM)', () => {
  it('DAM paga de atendimento ativo conta inteira; não paga não conta', () => {
    expect(valorDamArrecadado({ dam_paid: true, dam_value: 500, status: 'completed' })).toBe(500);
    expect(valorDamArrecadado({ dam_paid: false, dam_value: 500, status: 'completed' })).toBe(0);
  });
  it('cancelado com DAM paga conta até a restituição ser confirmada', () => {
    expect(valorDamArrecadado({ dam_paid: true, dam_value: 500, status: 'cancelled' })).toBe(500);
  });
  it('cancelado com restituição pendente continua contando até confirmar', () => {
    expect(valorDamArrecadado({ dam_paid: true, dam_value: 500, status: 'cancelled', restituicao_status: 'pendente', restituicao_valor: 500 })).toBe(500);
  });
  it('restituição confirmada desconta o valor restituído', () => {
    const s = { dam_paid: true, dam_value: '500', status: 'cancelled', restituicao_status: 'confirmada', restituicao_valor: '500' };
    expect(valorDamArrecadado(s)).toBe(0);
    expect(valorRestituido(s)).toBe(500);
    expect(valorDamArrecadado({ ...s, restituicao_valor: 200 })).toBe(300);
  });
});

describe('damEmRevisao', () => {
  it('só enquanto foi informada e ainda não confirmada', () => {
    expect(damEmRevisao({ dam_paid: false, dam_revisao_em: '2026-12-24T10:00:00Z' })).toBe(true);
    expect(damEmRevisao({ dam_paid: true, dam_revisao_em: '2026-12-24T10:00:00Z' })).toBe(false);
    expect(damEmRevisao({ dam_paid: false, dam_revisao_em: null })).toBe(false);
    expect(damEmRevisao({ dam_paid: false })).toBe(false); // banco ainda sem a coluna
    expect(damEmRevisao(null)).toBe(false);
  });
  it('em revisão não conta no arrecadado', () => {
    expect(valorDamArrecadado({ dam_paid: false, dam_value: 100, dam_revisao_em: 'x' } as any)).toBe(0);
  });
});
