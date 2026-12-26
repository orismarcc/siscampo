import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const rpc = vi.fn((_nome: string, a: any) => {
  const r = Promise.resolve({ data: { total: 1, valor: 10, itens: [{ id: `mes-${a._mes}` }] }, error: null });
  return Object.assign(r, { abortSignal: () => r });
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (n: string, a: any) => rpc(n, a) } }));
import { useDamsLista } from './useDams';

afterEach(() => onlineManager.setOnline(true));

describe('lista das DAMs sem internet', () => {
  it('ao trocar de mês não mostra as pessoas do mês anterior: avisa, e carrega quando a internet volta', async () => {
    const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cliente}>{children}</QueryClientProvider>;
    const { result, rerender } = renderHook(({ mes }) => useDamsLista('pagos', { ano: 2026, mes }), { wrapper, initialProps: { mes: 12 } });
    await waitFor(() => expect(result.current.itens.map((i) => i.id)).toEqual(['mes-12']));
    act(() => onlineManager.setOnline(false));
    rerender({ mes: 10 });
    expect(result.current.itens).toEqual([]);
    expect(result.current.isError).toBe(true);
    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(result.current.itens.map((i) => i.id)).toEqual(['mes-10']));
    expect(result.current.isError).toBe(false);
  });
});
