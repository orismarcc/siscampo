import { describe, expect, it } from 'vitest';
import { montarTermoPdf } from '@/lib/termoEntregaPdf';
import { pdfDoLote } from '@/lib/lotePdf';
import { friendlyDbError } from '@/lib/dbErrors';
import { cemBolinhas, chegouDepois, comNome, degraus, faixas, muitoParaPoucos, situacaoDoLote, sobras, type Lote } from './entregas';

const lote = (x: Partial<Lote> = {}) => ({ id: 'l', nome: 'Lote X', tipo_id: 't', tipo: 'Mudas de Caju', unidade: 'unidade', inicial: 100, entregue: 80, reservado: 0, restante: 20, esperam: 0, receberam: 8, primeira: '2026-03-02', chegou: '2026-03-01', cinco: 60, ...x }) as Lote;

describe('entregas', () => {
  it('fala o nome do que é entregue', () => {
    expect(comNome(2760, 'unidade', 'Mudas de Caju')).toBe('2.760 mudas');
    expect(comNome(1, 'unidade', 'KIT ORDENHADEIRA')).toBe('1 kit');
    expect(comNome(110000, 'unidade', 'Entrega de Alevinos')).toBe('110.000 alevinos');
    expect(comNome(2.5, 'kg', 'Mudas em quilo')).toBe('2,5 kg');
    expect(comNome(3, 'saco', 'Adubo')).toBe('3 sacos');
    expect(comNome(1, null, 'Coisa')).toBe('1 unidade');
    expect(comNome(0, 'unidade', 'Mudas de Caju')).toBe('0 mudas');
  });
  it('sabe a situação do lote', () => {
    expect(situacaoDoLote(lote())).toBe('sobra');
    expect(situacaoDoLote(lote({ restante: 0, entregue: 100 }))).toBe('tudo');
    expect(situacaoDoLote(lote({ esperam: 2 }))).toBe('falta');
    expect(situacaoDoLote(lote({ entregue: 0, restante: 100 }))).toBe('novo');
    expect(chegouDepois(lote({ chegou: '2026-03-03' }))).toBe(true);
    expect(chegouDepois(lote({ chegou: '2026-03-02' }))).toBe(false);
  });
  it('soma as sobras só quando é a mesma coisa', () => {
    expect(sobras([lote(), lote({ restante: 5, tipo: 'Mudas de Manga' }), lote({ restante: 0 })])).toEqual({ lotes: 2, valor: 25, texto: 'mudas sobraram em 2 lotes' });
    expect(sobras([lote(), lote({ tipo: 'Entrega de Alevinos' })])?.texto).toBe('lotes com sobra');
    expect(sobras([lote({ restante: 0 })])).toBeNull();
  });
  it('separa as pessoas em faixas redondas, sem perder ninguém', () => {
    const v = [5, 8, 10, 12, 15, 20, 25, 40, 150, 565].map((q, i) => ({ q, n: i === 5 ? 20 : 3 })), f = faixas(v);
    expect(f.reduce((s, x) => s + x.pessoas, 0)).toBe(v.reduce((s, x) => s + x.n, 0));
    expect(f[0].nome).toMatch(/^até /); expect(f[f.length - 1].nome).toMatch(/^mais de /);
    expect(faixas([{ q: 400, n: 200 }, { q: 800, n: 25 }])).toEqual([{ nome: '400', pessoas: 200 }, { nome: '800', pessoas: 25 }]);
    expect(faixas([])).toEqual([]);
    const quebrado = [0.5, 1.5, 2.5, 3.5, 4.5, 9.5].map((q) => ({ q, n: 1 }));
    expect(faixas(quebrado).reduce((s, x) => s + x.pessoas, 0)).toBe(6);
  });
  it('desce o estoque dia a dia', () => {
    const { passos, maior } = degraus(100, [{ dia: '2026-03-02', n: 2, q: 10 }, { dia: '2026-03-05', n: 5, q: 60 }]);
    expect(passos.map((p) => p.resta)).toEqual([90, 30]); expect(maior?.dia).toBe('2026-03-05');
    expect(degraus(10, []).maior).toBeNull();
  });
  it('mostra onde poucos levaram muito', () => {
    expect([...muitoParaPoucos([{ id: 'a', nome: 'A', pessoas: 20, q: 200 }, { id: 'b', nome: 'B', pessoas: 1, q: 300 }])]).toEqual(['b']);
    expect(muitoParaPoucos([{ id: 'a', nome: 'A', pessoas: 1, q: 200 }]).size).toBe(0);
  });
  it('acende sempre cem bolinhas', () => {
    expect(cemBolinhas([334, 391, 230])).toEqual([35, 41, 24]);
    expect(cemBolinhas([1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
    expect(cemBolinhas([0, 0, 0])).toEqual([0, 0, 0]);
  });
  it('junta vários termos em um arquivo, cada um em página nova', () => {
    const t = { objeto: 'mudas de caju', quantidade: 10, unidade: 'unidade', produtor: 'Pessoa Inventada', data: new Date(2026, 0, 5) }, um = montarTermoPdf(t).getNumberOfPages();
    expect(montarTermoPdf(t, montarTermoPdf(t)).getNumberOfPages()).toBe(um * 2);
  });
  it('imprime a lista do lote com todos', () => {
    const itens = Array.from({ length: 60 }, (_, i) => ({ id: `${i}`, produtor_id: `${i}`, produtor: `Pessoa ${i}`, tipo: null, foto: null, lotes: [], q: 5, lugar_id: i < 30 ? 'a' : null, lugar: i < 30 ? 'PA Teste' : null, feita: i % 2 === 0, dia: '2026-03-02', marcada: null, termo: false }));
    expect(pdfDoLote(lote(), itens).getNumberOfPages()).toBeGreaterThan(1);
  });
  it('passa adiante a explicação do banco', () => expect(friendlyDbError({ message: 'Entrega: informe a quantidade.' })).toBe('Informe a quantidade.'));
});
