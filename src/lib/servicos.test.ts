import { describe, expect, it } from 'vitest';
import { agrupar, contar, figura, lerLitros, mesesDoAno, semOperador, totaisDoAno, type Registro, type Servico } from './servicos';

const S = (nome: string, x: Partial<Servico> = {}): Servico => ({ id: nome, nome, descricao: null, grupo: 'patrulha_mecanizada', maquina: null, ligado: true, distancia: false, foto: null, feitos: 0, esperando: 0, execucao: 0, horas: null, ultimo: null, operadores: [], em_uso: false, ...x });
const R = (fuel_type: string, mes: string, liters: number): Registro => ({ id: `${fuel_type}${mes}`, fuel_type, reference_month: `${mes}-01`, liters });

describe('serviços', () => {
  it('agrupa na ordem certa; o mais usado primeiro, mesmo desligado', () => {
    const l = [S('Mudas', { grupo: 'entregas' }), S('Grade', { feitos: 3 }), S('PC', { feitos: 2, esperando: 9, ligado: false }), S('Solto', { grupo: null }), S('Antigo', { grupo: 'nao_existe_mais' })];
    expect(agrupar(l, null, '').map((g) => [g.grupo, g.itens.map((s) => s.nome)])).toEqual([['Patrulha Mecanizada', ['PC', 'Grade']], ['Entregas', ['Mudas']], ['Sem grupo', ['Antigo', 'Solto']]]);
    expect(agrupar(l, 'desligados', '').flatMap((g) => g.itens.map((s) => s.nome))).toEqual(['PC']);
    expect([contar(l, null), contar(l, 'ligados'), contar(l, 'esperando')]).toEqual([5, 4, 1]);
  });
  it('a busca ignora acento', () => expect(agrupar([S('Pá Carregadeira'), S('PC')], null, 'pa ').flatMap((g) => g.itens.map((s) => s.nome))).toEqual(['Pá Carregadeira']));
  it('escolhe a foto de exemplo pela máquina, depois pelo nome, depois pelo grupo', () => {
    expect(figura(S('Qualquer', { maquina: 'pc' }))).toBe('pc');
    expect(figura(S('Logística de Calcário', { grupo: 'calcario' }))).toBe('calcario');
    expect([['Roçadeira'], ['Perfuração de solo'], ['Furador de Solo'], ['Retinha', 'patrulha_mecanizada'], ['Pá Carregadeira'], ['Mudas de Açaí', 'entregas'], ['Mudas de Banana', 'entregas'], ['Mudas de Cupuaçu', 'entregas'], ['Mudas de Laranja Ponkã', 'entregas'], ['Mudas de Limão', 'entregas'], ['Mudas de Ipê', 'entregas'], ['Pintainhos', 'entregas'], ['Poço Artesiano', 'entregas'], ['Sementes', 'entregas'], ['Coisa nova']].map(([n, g]) => figura(S(n, g ? { grupo: g } : {})))).toEqual(['rocadeira', 'furo', 'furador', 'retro', 'pa', 'acai', 'banana', 'cupuacu', 'ponka', 'limao', 'muda', 'ave', 'poco', 'caixa', 'trator']);
  });
  it('só avisa que falta operador onde existe operador', () => {
    expect(semOperador(S('Plantadeira', { esperando: 1 }))).toBe(true);
    expect(semOperador(S('Mudas', { esperando: 1, grupo: 'entregas' }))).toBe(false);
    expect(semOperador(S('Visita', { esperando: 1, grupo: 'assistencia_tecnica' }))).toBe(false);
    expect(semOperador(S('PC', { esperando: 1, operadores: ['Zeca'] }))).toBe(false);
  });
});

describe('combustível', () => {
  const rs = [R('Diesel', '2026-03', 100), R('Gasolina', '2026-03', 50.5), R('GNV', '2026-03', 9), R('Arla 32', '2026-03', 1), R('Diesel', '2025-03', 70), R('Diesel', '2025-12', 5), R('Gasolina', '2026-04', 0)];
  it('soma cada mês e compara com o ano anterior', () => {
    const m = mesesDoAno(rs, 2026);
    expect(m).toHaveLength(12);
    expect(m[2]).toEqual({ mes: 2, tem: true, total: 160.5, antes: 70, partes: [0, 100, 50.5, 10] });
    expect(m[3]).toMatchObject({ tem: true, total: 0 });
    expect(m[11]).toMatchObject({ tem: false, total: 0, antes: 5 });
  });
  it('cada combustível guarda a sua cor', () => expect(totaisDoAno(rs, 2026)).toEqual([{ nome: 'Diesel S10', litros: 0, cor: 0 }, { nome: 'Diesel', litros: 100, cor: 1 }, { nome: 'Gasolina', litros: 50.5, cor: 2 }, { nome: 'Arla 32', litros: 1, cor: 3 }, { nome: 'GNV', litros: 9, cor: 3 }]));
  it.each([['1.300', 1300], ['1300', 1300], ['1.300,5', 1300.5], ['1300,50', 1300.5], ['1300.5', 1300.5], ['12.345.678', 12345678], ['300 litros', 300], ['0', 0], ['', null], ['  ', null]])('lê "%s"', (t, n) => expect(lerLitros(t)).toBe(n));
  it.each(['2x', '-5', '1,2,3', '1.30.0', 'abc', '13,555'])('não aceita "%s"', (t) => expect(lerLitros(t)).toBeNaN());
});
