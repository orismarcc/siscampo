import { describe, expect, it } from 'vitest';
import { chaveDoDia, diaDe, diasDoMes, esperaCerta, fraseDoDia, intensidade, mesValido, nomeDoDia, outroMes, porDia } from './calendario';

const hoje = new Date(2026, 11, 16, 9), s = (nome: string, x: object) => ({ producers: { name: nome }, ...x });
describe('calendário', () => {
  it('a semana começa na segunda e o mês tem todos os dias', () => {
    expect(diasDoMes('2026-12').vazias).toBe(1); // 1º de dezembro de 2026 é terça
    expect(diasDoMes('2026-12').dias).toHaveLength(31);
    expect(diasDoMes('2027-02').dias.at(-1)).toBe('2027-02-28');
    expect(diasDoMes('2026-11').vazias).toBe(6); // domingo é a última casa
  });
  it('vira o ano nos dois sentidos e ignora mês inventado', () => {
    expect(outroMes('2026-12', 1)).toBe('2027-01');
    expect(outroMes('2026-01', -1)).toBe('2025-12');
    expect(mesValido('2026-13', hoje)).toBe('2026-12');
    expect(mesValido(null, hoje)).toBe('2026-12');
  });
  it('cada atendimento cai no seu dia; o que está em execução aparece hoje', () => {
    const noite = new Date(2026, 11, 10, 23, 30).toISOString();
    const d = porDia({ feito: [s('Zilda', { completed_at: noite }), s('Adão', { completed_at: noite })], execucao: [s('Ivo', { started_at: noite })], marcado: [s('Rui', { appointment_date: '2026-12-18' })], novo: [s('Eva', { created_at: noite })] }, hoje);
    expect(d.get('2026-12-10')!.feito.map((x) => x.producers.name)).toEqual(['Adão', 'Zilda']);
    expect(d.get('2026-12-10')!.novo).toHaveLength(1);
    expect(d.get('2026-12-16')!.execucao).toHaveLength(1);
    expect(d.get('2026-12-18')!.marcado).toHaveLength(1);
  });
  it('data sem hora não muda de dia', () => { expect(diaDe('2026-12-18')).toBe('2026-12-18'); expect(chaveDoDia(hoje)).toBe('2026-12-16'); });
  it('a frase diz o que houve e avisa do marcado que passou', () => {
    const v = { feito: [], execucao: [], marcado: [], novo: [] };
    expect(fraseDoDia({ ...v, feito: [{ operador: { name: 'A' } }, { operador: { name: 'B' } }], novo: [{}] }, '2026-12-10', hoje)).toBe('2 serviços feitos por 2 pessoas, 1 pedido novo');
    expect(fraseDoDia({ ...v, marcado: [{}] }, '2026-12-10', hoje)).toBe('1 marcado que não foi feito');
    expect(fraseDoDia({ ...v, marcado: [{}] }, '2026-12-18', hoje)).toBe('1 marcado');
    expect(fraseDoDia(undefined, '2026-12-20', hoje)).toBe('Nada marcado');
    expect(fraseDoDia(undefined, '2026-12-01', hoje)).toBe('Nada registrado');
  });
  it('data de pagamento com o ano errado não vira milhares de dias', () => { expect(esperaCerta(169)).toBe(169); expect(esperaCerta(730794)).toBeNull(); });
  it('nomes dos dias perto de hoje e tons da cor', () => {
    expect([15, 16, 17, 21].map((n) => nomeDoDia(`2026-12-${n}`, hoje))).toEqual(['Ontem', 'Hoje', 'Amanhã', 'Segunda-feira']);
    expect([0, 1, 5, 10].map((n) => intensidade(n, 10))).toEqual([0, 1, 2, 3]);
    expect(intensidade(1, 1)).toBe(1);
  });
});
