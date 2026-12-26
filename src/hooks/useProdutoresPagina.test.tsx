import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const lista = vi.hoisted(() => ({ atual: { data: undefined as any[] | undefined, isError: false }, pedidos: [] as boolean[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/hooks/useSupabaseData', () => ({
  PRODUCER_COLUMNS: 'id',
  useProducers: ({ enabled }: { enabled: boolean }) => { lista.pedidos.push(enabled); return lista.atual; },
}));
import { toast } from '@/hooks/use-toast';
import { useProdutoresDoFormulario } from './useProdutoresPagina';

describe('useProdutoresDoFormulario', () => {
  beforeEach(() => { lista.atual = { data: undefined, isError: false }; lista.pedidos.length = 0; vi.mocked(toast).mockClear(); });

  it('fechado: não baixa nada', () => {
    const { result } = renderHook(() => useProdutoresDoFormulario(false, () => {}));
    expect(lista.pedidos.every((p) => !p)).toBe(true);
    expect(result.current.pronto).toBe(false);
  });

  it('aberto, mas ainda baixando: o formulário espera', () => {
    const { result } = renderHook(() => useProdutoresDoFormulario(true, () => {}));
    expect(result.current.pronto).toBe(false);
  });

  it('baixou: o formulário aparece com o cadastro', () => {
    lista.atual = { data: [{ id: 'p1' }], isError: false };
    const { result } = renderHook(() => useProdutoresDoFormulario(true, () => {}));
    expect(result.current).toEqual({ produtores: [{ id: 'p1' }], pronto: true });
  });

  it('falhou: fecha e avisa, em vez de abrir sem o cadastro', async () => {
    lista.atual = { data: undefined, isError: true };
    const fechar = vi.fn();
    renderHook(() => useProdutoresDoFormulario(true, fechar));
    await waitFor(() => expect(fechar).toHaveBeenCalledTimes(1));
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
