import { describe, expect, it } from 'vitest';
import { doGrupo, emAberto, idade, indicacoes, iniciais, montarPessoas, naSituacao, paraWhatsApp, procurar, servicosParados, somaIndicacoes, ZERADO, type Indicador } from './colaboradores';

const n = (x: object) => ({ ...ZERADO, ...x });
const quem = (id: string, nome: string): Indicador => ({ id, nome, funcao: 'Vereador(a)', cargo: null, partido: 'ABC', telefone: null, email: null, nascimento: null, naturalidade: null, biografia: null, link: null, foto_url: null, is_active: true });
const l = montarPessoas({
  admins: [{ id: 'a', name: 'Marta', jobTitle: 'Supervisor' }],
  operadores: [{ id: 'o1', name: 'Zeca', is_active: true }, { id: 'o2', name: 'Álvaro', is_active: false }, { id: 'o3', name: 'Beto', is_active: true }],
  tecnicos: [{ id: 't', name: 'Helena', cargo: 'Agrônoma', is_active: true }], motoristas: [{ id: 'm', name: 'Rui Inventado', is_active: true, email: 'x@y.z' }],
  indicadores: [quem('v', 'Diva Inventada')],
  resumo: { operadores: { o2: n({ feitos: 9, esperando: 3, execucao: 1 }) }, tecnicos: {}, indicadores: { v: n({ feitos: 2, esperando: 1, cancelados: 1 }) } },
});
describe('colaboradores', () => {
  it('ativos primeiro, em ordem alfabética', () => { expect(doGrupo(l, 'operador').map((p) => p.nome)).toEqual(['Beto', 'Zeca', 'Álvaro']); });
  it('quem indica só aparece na aba própria', () => { expect(doGrupo(l, null)).toHaveLength(6); expect(doGrupo(l, 'indica')[0].funcao).toBe('Vereador(a), ABC'); });
  it('desativado com serviço em aberto pede atenção', () => {
    const p = l.find((x) => x.id === 'o2')!;
    expect(servicosParados(p)).toBe(4); expect(naSituacao(p, 'parados')).toBe(true); expect(naSituacao(p, 'ativos')).toBe(false);
    expect(l.filter((x) => naSituacao(x, 'parados'))).toHaveLength(1);
  });
  it('sem os números ainda, não finge que é zero', () => { expect(montarPessoas({ admins: [], operadores: [{ id: 'o', name: 'X' }], tecnicos: [], motoristas: [], indicadores: [] })[0].numeros).toBeNull(); });
  it('busca sem acento, por nome ou função', () => { expect(procurar(l, 'alvaro')).toHaveLength(1); expect(procurar(l, 'agronoma')[0].id).toBe('t'); });
  it('soma das indicações inclui as canceladas no total', () => { expect(somaIndicacoes(doGrupo(l, 'indica'))).toEqual({ total: 4, feitos: 2, execucao: 0, esperando: 1, cancelados: 1 }); expect(indicacoes(null)).toBe(0); expect(emAberto(null)).toBe(0); });
  it('iniciais, idade e telefone', () => {
    expect(iniciais('Ana Paula Souza')).toBe('AS'); expect(iniciais('Ana')).toBe('A');
    expect(idade('1980-12-26', new Date(2026, 11, 25))).toBe(45); expect(idade('1980-12-25', new Date(2026, 11, 25))).toBe(46);
    expect(paraWhatsApp('(66) 90000-0000')).toBe('5566900000000'); expect(paraWhatsApp('123')).toBe('');
  });
});
