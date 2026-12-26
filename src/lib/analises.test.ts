import { describe, expect, it } from 'vitest';
import { ateHoje, comparar, diferenca, contaEntregas, diasParados, entregasPorMes, filtrar, linkAtendimentos, linkEntregas, manchete, porMes, preparar, primeiro, produtores, quantia, quemFez, ranking, soma, tempoParado, tom, type DadosAnalises } from './analises';

const d: DadosAnalises = {
  ano: 2026, anos: [2026, 2025],
  lugares: [{ id: 'L0', nome: 'PA Um' }, { id: 'L1', nome: 'PA Dois' }],
  tipos: [{ id: 'T0', nome: 'Grade', categoria: 'patrulha_mecanizada', op: 'grade' }, { id: 'T1', nome: 'PC', categoria: 'patrulha_mecanizada', op: 'pc' }, { id: 'T2', nome: 'Calcário', categoria: 'calcario', op: null }, { id: 'T3', nome: 'Mudas', categoria: 'entregas', op: null }],
  quem: [{ id: 'Q0', nome: 'Ana', tecnico: false }, { id: 'Q1', nome: 'Beto', tecnico: true }],
  servicos: [
    [2026, 3, 1, 0, 0, 0, 1, 2, 2.5, 30, null], [2026, 3, 1, 0, 1, 0, 1, 5, 9, 60, null], [2026, 4, 2, 1, 1, 0, 2, 4, null, 50, null],
    [2026, 12, 20, 1, 2, null, 3, 7, 8, 100, 12], [2025, 3, 1, 0, 1, 1, 1, 3, null, 40, null], [2025, 12, 30, 0, 1, 1, 1, 3, null, 40, null],
  ],
  entregas: [[2026, 5, 1, 0, 1, 1, 3, 20], [2026, 5, 1, 0, 1, 1, 3, 30], [2026, 6, 1, null, 2, 2, 3, 7]],
  cadastrados: [], manutencoes: [],
};
const b = preparar(d), a26 = filtrar(b.feitos, 2026, {}), a25 = filtrar(b.feitos, 2025, {});

describe('análises', () => {
  it('hectares são só da grade; horas e diesel não contam o calcário', () => {
    expect([soma(a26, 'n'), soma(a26, 'h'), soma(a26, 'ha'), soma(a26, 'l'), soma(a26, 't'), soma(a26, 'litros')]).toEqual([4, 11, 2.5, 140, 12, 240]);
  });
  it('dividir por mês, lugar ou serviço dá sempre o mesmo total', () => {
    const total = (l: { valor: number }[]) => l.reduce((t, x) => t + x.valor, 0);
    expect(porMes(a26, (x) => x.n).reduce((x, y) => x + y)).toBe(4);
    for (const k of ['lugar', 'tipo', 'quem'] as const) expect(total(ranking(a26, a25, (x) => x[k], (x) => x.n, b.nomes[k]))).toBe(4);
  });
  it('lista do maior para o menor, com o ano anterior ao lado', () => {
    expect(ranking(a26, a25, (x) => x.lugar, (x) => x.n, b.nomes.lugar)).toEqual([{ id: 'L0', nome: 'PA Um', valor: 2, antes: 2 }, { id: 'L1', nome: 'PA Dois', valor: 2, antes: 0 }]);
  });
  it('os filtros se somam', () => {
    expect(filtrar(b.feitos, 2026, { categoria: 'patrulha_mecanizada', mes: 2, lugar: 'L0' })).toHaveLength(2);
    expect(filtrar(b.feitos, 2026, { quem: '' })).toHaveLength(1);
  });
  it('produtor repetido conta uma vez; dois serviços no mesmo dia são um dia', () => {
    expect(produtores(a26)).toBe(3);
    expect(quemFez(a26, b.nomes.quem)).toEqual([{ id: 'Q0', nome: 'Ana', servicos: 3, dias: 2, porDia: 1.5 }, { id: '', nome: 'Sem operador anotado', servicos: 1, dias: 1, porDia: 1 }]);
  });
  it('entrega com dois itens é uma entrega só', () => {
    expect(contaEntregas(b.entregues)).toBe(2);
    expect(entregasPorMes(b.entregues).slice(4, 6)).toEqual([1, 1]);
  });
  it('no ano que corre, o anterior conta até o mesmo dia', () => {
    const hoje = new Date(2026, 11, 25);
    expect(ateHoje(a25, 2026, hoje)).toHaveLength(1);
    expect(ateHoje(a25, 2025, hoje)).toHaveLength(2);
    expect(comparar(12, 10, 2026, 'n', hoje)).toBe('Em 2025, até esta mesma data, foram 10. 20% a mais.');
    expect(comparar(5, 10, 2025, 'l', hoje)).toBe('Em 2024 foram 10 L. 50% a menos.');
    expect(comparar(50, 10, 2025, 'n', hoje)).toBe('Em 2024 foram 10. Agora é 5,0 vezes isso.');
    expect(comparar(3, 0, 2025, 'n', hoje)).toBe('Em 2024 não houve.');
  });
  it('os endereços levam os filtros', () => {
    expect(linkAtendimentos(2026, { mes: 3, tipo: 'T1', lugar: 'L0', quem: '' })).toBe('/services?tab=archived&ano=2026&mes=4&tipo=T1&assentamento=L0&operador=ninguem');
    expect(linkEntregas(2026, { lugar: 'L1' })).toBe('/deliveries?aba=realizadas&ano=2026&assentamento=L1');
  });
  it('números e tempos por extenso', () => {
    expect([quantia(0.5, 'ha'), quantia(1234.4, 'l'), quantia(3, 'h')]).toEqual(['0,5', '1.234', '3']);
    expect([tom(1, 10), tom(10, 10), tom(5, 10)]).toEqual([0, 4, 2]);
    expect(diasParados({ inicio: '2026-01-01T12:00:00Z', fim: '2026-01-04T12:00:00Z' })).toBe(3);
    expect([tempoParado(0.01), tempoParado(0.125), tempoParado(1), tempoParado(3.08), tempoParado(3.3), tempoParado(12.4)]).toEqual(['menos de 1 hora', '3 horas', '1 dia', '3,1 dias', '3,3 dias', '12 dias']);
  });
  it('a diferença cabe em um quadro e não compara com zero', () => {
    expect(diferenca(374, 181)).toEqual({ texto: '107% a mais', sentido: 1 });
    expect(diferenca(80, 100)).toEqual({ texto: '20% a menos', sentido: -1 });
    expect(diferenca(40, 10)?.texto).toBe('4,0 vezes');
    expect(diferenca(7, 7)).toEqual({ texto: 'Igual', sentido: 0 });
    expect(diferenca(1000, 999)?.texto).toBe('Quase igual');
    expect(diferenca(5, 0)).toBeNull();
  });
  it('a frase do gráfico não aponta um vencedor quando há empate', () => {
    const l = (...v: number[]) => v.map((valor, i) => ({ nome: ['janeiro', 'fevereiro', 'março'][i], valor }));
    expect(manchete(l(1, 5, 2), 'n', true)).toBe('Fevereiro foi o mês mais forte, com 5 serviços');
    expect(manchete(l(5, 5, 2), 'h', true)).toBe('Janeiro e fevereiro foram os meses mais fortes, com 5 h cada');
    expect(manchete(l(5, 5, 5), 'n', true)).toBe('Os meses ficaram parecidos');
    expect(manchete(l(0, 1, 0), 'n', true)).toBe('Tudo em fevereiro: 1 serviço');
    expect(manchete(l(0, 0, 0), 'n', false)).toBe('Nada registrado com essa escolha');
    const x = (id: string, valor: number) => ({ id, nome: id, valor, antes: null });
    expect([primeiro([x('a', 2), x('b', 2)]), primeiro([x('a', 3), x('b', 2)])?.id]).toEqual([null, 'a']);
  });
});
