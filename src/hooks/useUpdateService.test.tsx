import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MUDOU_DEPOIS, soOQueMudou } from '@/lib/edicaoAtendimento';

// Um atendimento "no banco": a condição e a gravação acontecem juntas, como no banco de verdade.
const banco = vi.hoisted(() => ({ linha: {} as Record<string, unknown> }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ update: (p: Record<string, unknown>) => {
  const regras: [string, unknown][] = [], fim = () => { if (!regras.every(([k, v]) => (banco.linha[k] ?? null) === v)) return null; Object.assign(banco.linha, p); return { ...banco.linha }; };
  const q: any = { eq: (k: string, v: unknown) => { regras.push([k, v]); return q; }, is: (k: string) => { regras.push([k, null]); return q; }, select: () => q, maybeSingle: async () => ({ data: fim(), error: null }), single: async () => ({ data: fim(), error: null }) };
  return q;
} }) } }));
import { useUpdateService } from './useSupabaseData';

const visto = { id: 's1', status: 'in_progress', completed_at: null, dam_paid: false, notes: 'antes' };
const formulario = { status: 'in_progress', completed_at: null, dam_paid: false, notes: 'corrigida' };
const usar = () => renderHook(() => useUpdateService(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider> }).result;

beforeEach(() => { banco.linha = { ...visto }; toast.mockClear(); });

describe('duas pessoas no mesmo atendimento', () => {
  it('o operador finaliza com a edição aberta: salvar a observação não reabre o atendimento', async () => {
    Object.assign(banco.linha, { status: 'completed', completed_at: '2026-12-26T18:00:00+00:00', dam_paid: true });
    const r = usar();
    await act(async () => { await r.current.mutateAsync({ id: 's1', antes: visto, ...soOQueMudou(visto, formulario) }); });
    expect(banco.linha).toMatchObject({ notes: 'corrigida', status: 'completed', completed_at: '2026-12-26T18:00:00+00:00', dam_paid: true });
  });
  it('as duas mudam a situação: a segunda é recusada, com aviso, e nada se perde', async () => {
    Object.assign(banco.linha, { status: 'completed' });
    const r = usar();
    await act(async () => { await expect(r.current.mutateAsync({ id: 's1', antes: visto, status: 'pending' })).rejects.toThrow(MUDOU_DEPOIS); });
    expect(banco.linha.status).toBe('completed');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: MUDOU_DEPOIS, variant: 'destructive' }));
  });
  it('sem conflito, grava', async () => {
    const r = usar();
    await act(async () => { await r.current.mutateAsync({ id: 's1', antes: visto, status: 'completed' }); });
    expect(banco.linha.status).toBe('completed');
  });
});
