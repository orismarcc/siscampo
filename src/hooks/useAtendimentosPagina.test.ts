import { beforeEach, describe, expect, it, vi } from 'vitest';

const linhas = Array.from({ length: 450 }, (_, i) => ({ id: `s${i}`, producer_id: `p${i % 3}`, producers: { name: `P${i % 3}`, gleba_id: 'g-cadastro' }, property: i === 1 ? { name: 'Sítio', gleba_id: 'g-sitio' } : null }));
const pedidos: { tabela: string; ids: string[] }[] = [];
let falhaCpf = false;

const consulta = (tabela: string, ler: (ids: string[]) => any[]) => ({
  select() { return this; },
  in(_c: string, ids: string[]) {
    pedidos.push({ tabela, ids });
    return Promise.resolve(tabela === 'cpf' && falhaCpf ? { data: null, error: new Error('sem rede') } : { data: ler(ids), error: null });
  },
});
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (t: string) => consulta(t, (ids) => t === 'services'
      ? linhas.filter((l) => ids.includes(l.id)).reverse() // o banco não garante a ordem
      : ids.map((id) => ({ id, name: id }))),
    rpc: () => consulta('cpf', (ids) => ids.map((id) => ({ id, cpf: `cpf-${id}` }))),
  },
}));

import { buscarAtendimentos } from './useAtendimentosPagina';

describe('buscarAtendimentos', () => {
  beforeEach(() => { pedidos.length = 0; falhaCpf = false; });

  it('devolve na ordem pedida, com o CPF junto', async () => {
    const r = await buscarAtendimentos(['s2', 's0', 's1']);
    expect(r.servicos.map((s) => s.id)).toEqual(['s2', 's0', 's1']);
    expect(r.produtores.find((p) => p.id === 'p2')?.cpf).toBe('cpf-p2');
  });

  it('usa a gleba da propriedade adicional', async () => {
    const r = await buscarAtendimentos(['s1', 's0']);
    expect(r.servicos.map((s) => s.producers.gleba_id)).toEqual(['g-sitio', 'g-cadastro']);
  });

  it('relatório grande vai em lotes de 200, sem perder nenhum', async () => {
    const r = await buscarAtendimentos(linhas.map((l) => l.id));
    expect(r.servicos).toHaveLength(450);
    expect(pedidos.filter((p) => p.tabela === 'services').map((p) => p.ids.length)).toEqual([200, 200, 50]);
  });

  it('sem o CPF a busca falha: nunca sai documento com CPF em branco', async () => {
    falhaCpf = true;
    await expect(buscarAtendimentos(['s0'])).rejects.toThrow('sem rede');
  });

  it('lista vazia não consulta nada', async () => {
    expect(await buscarAtendimentos([])).toEqual({ servicos: [], produtores: [] });
    expect(pedidos).toHaveLength(0);
  });
});
