import { describe, expect, it, vi } from 'vitest';
vi.mock('@/assets/logo-transparent.png', () => ({ default: '' }));
import { contar, pdfDaPessoa } from './pessoaPdf';
import type { Pessoa } from './colaboradores';

const l = Array.from({ length: 60 }, (_, i) => ({ id: String(i), status: ['completed', 'pending', 'proximo', 'in_progress', 'cancelled'][i % 5], scheduled_date: '2026-03-01', created_at: i < 10 ? '2025-05-01' : '2026-03-01', completed_at: i % 5 ? null : '2026-04-02', producers: { name: `Produtor ${i}` }, demand_types: { name: 'Grade' }, settlements: null }));
const p = { nome: 'Diva Inventada', funcao: 'Vereador(a)', grupo: 'indica' } as Pessoa;
describe('relatório de indicações', () => {
  it('as situações somam o total', () => { const c = contar(l); expect(c).toEqual({ total: 60, feitos: 12, execucao: 12, esperando: 24, cancelados: 12 }); expect(c.feitos + c.execucao + c.esperando + c.cancelados).toBe(c.total); });
  it('lista grande passa de página e o ano filtra', () => { const tudo = pdfDaPessoa(p, l, null).output(), ano = pdfDaPessoa(p, l, 2026).output(); expect(tudo).toContain('Lista completa \\(60\\)'); expect(ano).toContain('Lista completa \\(50\\)'); expect(pdfDaPessoa(p, l, null).getNumberOfPages()).toBeGreaterThan(1); });
  it('sem nenhum pedido no ano, sai só o resumo zerado', () => { expect(pdfDaPessoa(p, l, 2020).getNumberOfPages()).toBe(1); });
});
