import { describe, expect, it } from 'vitest';
import { calcularMetricas, type AtendimentoAssociacao } from '@/lib/associacoes';
import { acharAssociados, formatarCpf, situacaoDe, type Associado } from '@/lib/caderno';

const at = (id: string, situacao?: 'fila' | 'exec' | 'feito') => ({ id, associacao_id: 'a', associado_id: 'p' + id, producer_id: null, produtor_nome: 'X', demand_type_id: 's', data_atendimento: '2026-03-01', horas: 2, area_ha: 1, combustivel_litros: null, situacao }) as AtendimentoAssociacao;
const p = (nome: string, cpf: string) => ({ id: cpf, nome, cpf }) as Associado;

describe('caderno da associação', () => {
  it('só o finalizado entra nas somas; registro antigo, sem situação, continua contando', () => {
    const t = calcularMetricas([at('1'), at('2', 'feito'), at('3', 'fila'), at('4', 'exec')]).total;
    expect([t.atendimentos, t.horas, t.produtores]).toEqual([2, 4, 2]);
    expect(situacaoDe({}).id).toBe('feito');
  });
  it('acha por nome sem acento ou por CPF', () => {
    const l = [p('João Exemplo', '00000000001'), p('Ana Modelo', '00000000002')];
    expect(acharAssociados(l, 'joao').map((x) => x.nome)).toEqual(['João Exemplo']);
    expect(acharAssociados(l, '000.000.000-02').map((x) => x.nome)).toEqual(['Ana Modelo']);
    expect(acharAssociados(l, 'ana 0000')).toEqual([]);
    expect(formatarCpf('00000000001')).toBe('000.000.000-01');
  });
});
