import { describe, expect, it } from 'vitest';
import { combinam, partesDoValor, preco } from './patrimonio';
import { friendlyDbError } from './dbErrors';

const limpo = (t: string) => t.replace(/\u00a0/g, ' ');
describe('patrimônio', () => {
  it('o preço diz quando é cada um, quando varia e quando falta', () => {
    expect(limpo(preco({ n: 1, menor: 420, maior: 420, sem_valor: 0 }))).toBe('R$ 420,00');
    expect(limpo(preco({ n: 3, menor: 420, maior: 420, sem_valor: 0 }))).toBe('R$ 420,00 cada');
    expect(limpo(preco({ n: 3, menor: 420, maior: 420, sem_valor: 1 }))).toBe('R$ 420,00');
    expect(limpo(preco({ n: 2, menor: 18, maior: 150, sem_valor: 0 }))).toBe('de R$ 18,00 a R$ 150,00');
    expect(preco({ n: 2, menor: null, maior: null, sem_valor: 2 })).toBe('Sem valor');
  });
  it('a cor é do tipo, e os tipos raros se juntam sem perder valor', () => {
    const l = [{ nome: 'Móvel', n: 1, valor: 10 }, { nome: 'Outro', n: 2, valor: 5 }, { nome: 'Veículo', n: 1, valor: 100 }, { nome: 'Sem tipo', n: 1, valor: 1 }];
    expect(partesDoValor(l)).toEqual([{ nome: 'Veículos', cor: 0, valor: 100, n: 1 }, { nome: 'Móveis', cor: 3, valor: 10, n: 1 }, { nome: 'Outros', cor: 4, valor: 6, n: 3 }]);
    expect(partesDoValor(l.slice(0, 2))[1]).toMatchObject({ nome: 'Outros', cor: 4 });
  });
  it('sugere sem acento e some quando já é uma delas', () => {
    const l = ['Pátio', 'Sede', 'Pátio novo'];
    expect(combinam(l, 'pati', (x) => x)).toEqual(['Pátio', 'Pátio novo']);
    expect(combinam(l, 'PATIO', (x) => x)).toEqual([]);
    expect(combinam(l, '', (x) => x, 2)).toEqual(['Pátio', 'Sede']);
  });
  it('a recusa do banco chega em português', () => { expect(friendlyDbError({ message: 'Patrimônio: nada mudou neste bem.' })).toBe('Nada mudou neste bem.'); });
});
