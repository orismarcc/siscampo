import { describe, it, expect } from 'vitest';
import { diasDesde, erroNaData, itemDoAtendimento, lerValor, mascaraValor, mesesDoGrafico, mesInicial, resumido } from './dams';
import { damAtrasada, jaPagou, pagoNoPosto, valorDamArrecadado } from './damUtils';
import { diasDeEspera } from './espera';
import { montarExtrato } from './extratoDams';
import { justificativaRestituicao } from './oficioRestituicao';

const hoje = new Date(2026, 11, 24, 22, 30);
const vazio = { pago: 0, total: 0, devolvido: 0, devolucoes: 0 };
const ano = (com: Record<number, number>) => Array.from({ length: 12 }, (_, m) => (com[m] ? { ...vazio, pago: com[m], total: 1 } : vazio));

describe('valor digitado', () => {
  it('ponto, vírgula ou só números dão o mesmo valor', () => {
    for (const t of ['1211.15', '1.211,15', '121115', 'R$ 1.211,15']) expect(lerValor(mascaraValor(t))).toBe(1211.15);
    expect(mascaraValor('')).toBe('');
    expect(lerValor('')).toBe(0);
  });
  it('rótulo curto das barras', () => { expect(resumido(71900)).toBe('71,9 mil'); expect(resumido(604.3)).toBe('604'); });
});

describe('data do pagamento', () => {
  it('recusa ano digitado errado e data que não chegou', () => {
    expect(erroNaData('0026-02-19', hoje)).toMatch(/ano/);
    expect(erroNaData('2026-12-25', hoje)).toMatch(/não chegou/);
    expect(erroNaData('', hoje)).toBeTruthy();
    expect(erroNaData('2026-12-24', hoje)).toBeNull();
  });
  it('dias contados pelo calendário, sem depender da hora', () => { expect(diasDesde('2026-12-23', hoje)).toBe(1); expect(diasDesde('2026-12-24', hoje)).toBe(0); expect(diasDesde(null, hoje)).toBeNull(); });
});

describe('gráfico', () => {
  it('vai do primeiro mês com movimento até hoje e abre no último que teve', () => {
    expect(mesesDoGrafico(2026, ano({ 5: 10, 9: 20 }), hoje)).toEqual([5, 6, 7, 8, 9, 10, 11]);
    expect(mesInicial(2026, ano({ 5: 10, 9: 20 }), hoje)).toBe(9);
    expect(mesInicial(2026, ano({ 11: 5 }), hoje)).toBe(11);
    expect(mesInicial(2026, ano({}), hoje)).toBe(11);
    expect(mesesDoGrafico(2027, ano({}), new Date(2027, 0, 3))).toEqual([0]);
  });
});

describe('combustível pago no posto', () => {
  const posto = { status: 'pending', scheduled_date: '2026-11-01', posto_pago_em: '2026-12-20', posto_valor: 285.6, dam_value: 500, comunicado_emitido: true, comunicado_em: '2026-10-01' };
  it('conta como pago na fila, mas nunca soma nas DAMs', () => {
    expect(jaPagou(posto)).toBe(true);
    expect(valorDamArrecadado(posto)).toBe(0);
    expect(diasDeEspera(posto, hoje)).toBe(4);
    expect(damAtrasada(posto)).toBe(false);
  });
  it('sem o dia anotado também é pago no posto, sem inventar data nem valor', () => {
    const s = { ...posto, posto_pago_em: null, posto_valor: null, posto_sem_data: true };
    expect(jaPagou(s)).toBe(true); expect(damAtrasada(s)).toBe(false); expect(valorDamArrecadado(s)).toBe(0);
    expect(itemDoAtendimento({ id: 'x', ...s })).toMatchObject({ posto: true, valor: null, dia: null });
    expect(pagoNoPosto({ ...s, posto_revisao_em: '2026-12-21T10:00:00Z' })).toBe(false);
  });
  it('em revisão ainda não é pago', () => {
    const r = { ...posto, posto_revisao_em: '2026-12-21T10:00:00Z' };
    expect(pagoNoPosto(r)).toBe(false); expect(jaPagou(r)).toBe(false);
    expect(itemDoAtendimento({ id: 'x', ...r })).toMatchObject({ posto: true, revisao_do_posto: true, valor: 285.6, dia: '2026-12-20' });
  });
});

describe('prazo de 30 dias', () => {
  it('conta do comunicado, mesmo sem DAM emitida, e ignora cancelado', () => {
    const s = { status: 'pending', comunicado_emitido: true, comunicado_em: '2020-01-01' };
    expect(damAtrasada(s)).toBe(true);
    expect(damAtrasada({ ...s, status: 'cancelled' })).toBe(false);
    expect(damAtrasada({ ...s, dam_paid: true })).toBe(false);
    expect(damAtrasada({ ...s, dam_revisao_em: '2020-02-01' })).toBe(false);
  });
});

it('ofício de quem desistiu não fala de chuva', () => {
  const t = justificativaRestituicao('desistencia', 'escavação');
  expect(t).toMatch(/desistência do produtor/); expect(t).not.toMatch(/climátic|chuvos/);
});

it('extrato em PDF: quebra em páginas e soma certo', () => {
  const i = (n: number) => ({ ...itemDoAtendimento({ id: String(n), dam_value: 10.1, dam_paid_at: '2026-10-05', producers: { name: `Pessoa ${n}` } }) });
  const doc = montarExtrato('Outubro de 2026', Array.from({ length: 90 }, (_, n) => i(n)), [i(1)], undefined, hoje);
  expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  const texto = doc.output();
  expect(texto).toContain('898,90'); // 909,00 pagos − 10,10 devolvidos
});
