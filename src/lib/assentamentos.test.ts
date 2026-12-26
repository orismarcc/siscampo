import { describe, expect, it } from 'vitest';
import { caminho, falta, haQuanto, type Lugar } from './assentamentos';
import { pdfDoLugar } from './lugarPdf';

const l = (x: Partial<Lugar>) => ({ nome: 'PA Teste', produtores: 0, atendidos: 0, esperando: 0, feitos: 0, entregas: 0, tipos: [], glebas: [], operadores: [], ...x }) as Lugar;
describe('assentamentos', () => {
  it('lugar sem produtor não anda nem dá erro', () => { expect(caminho(l({}))).toBe(0); expect(falta(l({}))).toBe(0); expect(caminho(l({ produtores: 4, atendidos: 1 }))).toBe(0.25); });
  it('tempo em palavras', () => {
    const h = new Date(2026, 11, 25);
    expect([null, '2026-12-25', '2026-12-24', '2026-12-01', '2026-10-24', '2026-04-23', '2024-01-10'].map((d) => haQuanto(d, h))).toEqual(['', 'hoje', 'há 1 dia', 'há 24 dias', 'há 2 meses', 'há 8 meses', 'há 2 anos']);
  });
  it('relatório de lugar grande cabe em várias folhas, com e sem gleba', () => {
    const gente = Array.from({ length: 200 }, (_, i) => ({ id: `${i}`, nome: `Produtor ${i}`, telefone: null, gleba: 'GLEBA A', pedido: null, execucao: false, entrega: false }));
    expect(pdfDoLugar(l({ produtores: 210, atendidos: 10, glebas: ['GLEBA A'] }), gente, [{ scheduled_date: '2026-04-01', producers: { name: 'Produtor X' }, demand_types: { name: 'Grade' } }]).getNumberOfPages()).toBeGreaterThan(3);
    expect(pdfDoLugar(l({}), [], []).getNumberOfPages()).toBe(1);
  });
});
