import { describe, expect, it } from 'vitest';
import { daFila, iniciais, porLugar, quemPodeIr, semQuem, textoDaLista, type Filas, type Operador, type Pronto } from './filas';
import { friendlyDbError } from './dbErrors';

const I = (id: string, x: Partial<Pronto> = {}): Pronto => ({ id, operador: null, situacao: 'pending', produtor: `Pessoa ${id}`, tipo_id: 'pc', tipo: 'PC', grupo: null, maquina: 'pc', foto: null, lugar_id: 'a', lugar: 'PA Um', pedido: null, pago: 'dam', pago_em: null, lat: null, lng: null, ...x });
const O = (id: string, tipos: string[], x: Partial<Operador> = {}): Operador => ({ id, nome: id, ativo: true, recebe: true, feitos: 0, ultimo: null, lugares: [], tipos: tipos.map((t) => ({ id: t, nome: t, grupo: null, maquina: null, foto: null })), ...x });
const d: Filas = { ano: 2026, operadores: [O('Ana', ['pc']), O('Beto', ['pc'], { ativo: false, recebe: false }), O('Caio', ['grade']), O('Davi', [])], itens: [I('1'), I('2', { operador: 'Beto' }), I('3', { operador: 'Ana', situacao: 'proximo' }), I('4', { operador: 'sumiu' })] };

describe('filas dos operadores', () => {
  it('sem quem atenda: sem operador, desativado ou que não existe mais', () => {
    expect(semQuem(d).map((i) => i.id)).toEqual(['1', '2', '4']);
    expect(daFila(d, 'sem').map((i) => i.id)).toEqual(['1']);
  });
  it('oferece só ativos, primeiro quem faz o serviço, atende o lugar e tem menos na fila', () => {
    expect(quemPodeIr(d, [d.itens[0]]).map((x) => [x.o.id, x.naoFaz])).toEqual([['Davi', null], ['Ana', null], ['Caio', 'PC']]);
    const perto = { ...d, operadores: d.operadores.map((o) => (o.id === 'Ana' ? { ...o, lugares: ['a'] } : o)) };
    expect(quemPodeIr(perto, [d.itens[0]])[0].o.id).toBe('Ana');
    expect(quemPodeIr(d, [I('5'), I('6', { tipo_id: 'grade', tipo: 'Grade' })]).map((x) => [x.o.id, x.naoFaz])).toEqual([['Davi', null], ['Caio', 'PC'], ['Ana', 'Grade']]);
  });
  it('agrupa por assentamento, com os sem lugar no fim', () => {
    expect(porLugar([I('1', { lugar_id: null, lugar: null }), I('2', { lugar_id: 'z', lugar: 'PA Zebu' }), I('3')]).map((g) => g.nome)).toEqual(['PA Um', 'PA Zebu', 'Sem assentamento']);
  });
  it('a lista enviada leva só nome, lugar e serviço', () => {
    expect(textoDaLista(d.operadores[0], daFila(d, 'Ana'))).toBe('Atendimentos de Ana (1)\n\n1. Pessoa 3, PA Um, PC (próximo)');
    expect([iniciais('Ana Maria Exemplo'), iniciais('Zé'), iniciais('')]).toEqual(['AE', 'Z', '?']);
  });
  it('mostra o aviso do banco como ele veio', () => {
    expect(friendlyDbError({ message: 'Atendimento: um deles não existe mais. Confira a lista e tente de novo.' })).toBe('Um deles não existe mais. Confira a lista e tente de novo.');
    expect(friendlyDbError({ message: 'Entrega: informe a quantidade.' })).toBe('Informe a quantidade.');
  });
});
