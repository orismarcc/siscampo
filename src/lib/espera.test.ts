import { describe, expect, it } from 'vitest';
import { diasDeEspera, operadoresPara, semQuemAtenda, usaOperador } from './espera';

const base = { status: 'pending', scheduled_date: '2035-03-01', demand_type_id: 'pc', settlement_id: 'pa1' };

describe('diasDeEspera', () => {
  const hoje = new Date(2035, 2, 31, 23, 50);
  it('conta do pagamento quando a DAM foi paga', () => {
    expect(diasDeEspera({ ...base, dam_paid: true, dam_paid_at: '2035-03-21' }, hoje)).toBe(10);
  });
  it('conta do pedido quando não foi paga, ou quando falta a data do pagamento', () => {
    expect(diasDeEspera(base, hoje)).toBe(30);
    expect(diasDeEspera({ ...base, dam_paid: true, dam_paid_at: null }, hoje)).toBe(30);
  });
  it('data no futuro não vira espera negativa', () => {
    expect(diasDeEspera({ ...base, scheduled_date: '2035-04-10' }, hoje)).toBe(0);
  });
  it('atravessa a virada do ano', () => {
    expect(diasDeEspera({ ...base, scheduled_date: '2034-12-31' }, new Date(2035, 0, 1, 0, 5))).toBe(1);
  });
});

describe('operadoresPara', () => {
  const ops = [
    { id: 'a', name: 'Ana', is_active: true }, { id: 'b', name: 'Beto', is_active: true },
    { id: 'c', name: 'Caio', is_active: true }, { id: 'd', name: 'Dora', is_active: false },
  ];
  it('faz o serviço, depois atende o lugar, depois menos fila; desativado nunca aparece', () => {
    const r = operadoresPara(base, ops, { a: ['grade'], b: ['pc'], c: ['pc'] }, { a: ['pa1'], c: ['pa1'] }, { c: 9 });
    expect(r.map((o) => o.id)).toEqual(['c', 'b', 'a']);
    expect(r[0]).toMatchObject({ atendeLocal: true, fazTipo: true, naFila: 9 });
    expect(r[2].fazTipo).toBe(false);
  });
  it('sem tipos no cadastro, pode qualquer serviço', () => {
    expect(operadoresPara(base, ops, { a: [] }, {}, {}).every((o) => o.fazTipo)).toBe(true);
  });
});

it('assistência técnica e implementos não usam operador', () => {
  expect(['assistencia_tecnica', 'implementos_equipamentos', 'patrulha_mecanizada', null].map(usaOperador)).toEqual([false, false, true, true]);
});

describe('passar os atendimentos parados de um lugar', () => {
  const parados = [{ id: 1, demand_type_id: 'pc' }, { id: 2, demand_type_id: 'grade' }, { id: 3, demand_type_id: 'ater' }];
  const categoria = (t: string) => (t === 'ater' ? 'assistencia_tecnica' : 'patrulha_mecanizada');
  it('só vão os serviços que ele faz', () => {
    expect(semQuemAtenda(parados, ['pc'], categoria).map((s) => s.id)).toEqual([1]);
  });
  it('sem tipos no cadastro vão todos, menos os que não usam operador', () => {
    expect(semQuemAtenda(parados, undefined, categoria).map((s) => s.id)).toEqual([1, 2]);
  });
});
