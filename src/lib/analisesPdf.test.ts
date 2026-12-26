import { describe, expect, it, vi } from 'vitest';
vi.mock('@/assets/logo-transparent.png', () => ({ default: '' }));
import { montarPdf, type PedidoDeRelatorio } from './analisesPdf';
import { preparar, type DadosAnalises } from './analises';

const dados: DadosAnalises = {
  ano: 2025, anos: [2025], lugares: [{ id: 'L0', nome: 'PA Um' }, { id: 'L1', nome: 'PA Dois' }],
  tipos: [{ id: 'T0', nome: 'Grade', categoria: 'patrulha_mecanizada', op: 'grade' }, { id: 'T1', nome: 'Mudas', categoria: 'entregas', op: null }], quem: [{ id: 'Q0', nome: 'Ana Inventada', tecnico: false }],
  servicos: [[2025, 3, 1, 0, 0, 0, 1, 2, 2.5, 30, null], [2025, 4, 1, 1, 0, 0, 2, 3, 1, 40, null]], entregas: [[2025, 5, 1, 0, 1, 1, 1, 20]], cadastrados: [], manutencoes: [],
};
const texto = (p: Partial<PedidoDeRelatorio>) => montarPdf({ base: preparar(dados), dados, ano: 2025, filtro: {}, medida: 'n', dividir: 'mes', modelo: 'resumo', descricao: '', ...p }).output();

describe('relatório das análises', () => {
  it('sem filtro traz os dois lugares e as entregas', () => {
    const t = texto({}); ['Análises de 2025', 'PA Um', 'PA Dois', 'Itens entregues', 'Ana Inventada'].forEach((x) => expect(t).toContain(x));
  });
  it('com filtro de lugar só fala daquele lugar', () => {
    const t = texto({ filtro: { lugar: 'L1' }, descricao: 'PA Dois', modelo: 'lugares' }); expect(t).toContain('PA Dois'); expect(t).not.toContain('PA Um'); expect(t).not.toContain('Itens entregues');
  });
  it('a medida escolhida na tela vai para as tabelas', () => {
    const t = texto({ medida: 'h' }); expect(t).toContain('Horas por assentamento'); expect(t).toContain('3 h');
  });
  it('a lista traz cada atendimento', () => {
    const t = texto({ modelo: 'lista', lista: [{ produtor: 'Bento Fictício', servico: 'Grade', lugar: 'PA Um', quem: 'Ana', horas: 2, area: 2.5, dia: '01/03/25' }] });
    expect(t).toContain('Bento Fictício'); expect(t).toContain('01/03/25');
  });
});
