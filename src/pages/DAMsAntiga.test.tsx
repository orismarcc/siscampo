import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';

const mutate = vi.fn();
const base = { producer_id: 'p', demand_type_id: 't', status: 'completed', dam_issued: true, dam_issued_at: '2026-12-01', dam_paid: false };
let servicos: Record<string, unknown>[] = [];
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('@/hooks/useAuditLog', () => ({ useProfilesMap: () => ({ data: new Map([['c', 'Coord Fictício']]) }) }));
vi.mock('@/hooks/useSupabaseData', () => ({
  useServices: () => ({ data: servicos, isLoading: false }),
  useProducers: () => ({ data: [{ id: 'p', name: 'Ana Inventada' }] }),
  useDemandTypes: () => ({ data: [{ id: 't', name: 'PC' }] }),
  useSettlements: () => ({ data: [] }),
  useUpdateService: () => ({ mutate, isPending: false }),
}));
import { MemoryRouter } from 'react-router-dom';
import DAMPage from './DAMsAntiga';

const abrir = () => render(<MemoryRouter><DAMPage /></MemoryRouter>);

describe('DAMs em revisão', () => {
  beforeEach(() => {
    mutate.mockClear();
    servicos = [
      { ...base, id: 'a', dam_value: 100, dam_revisao_em: '2026-12-24T10:00:00Z', dam_revisao_por: 'c', dam_revisao_pago_em: '2026-12-20', dam_receipt_url: 'x' },
      { ...base, id: 'b' },
    ];
  });

  it('avisa quantas há, quem informou, e não soma no arrecadado', () => {
    abrir();
    expect(screen.getByText('1 pagamento para confirmar')).toBeTruthy();
    expect(screen.getByText(/Coord Fictício informou o pagamento em 20\/12\/2026/)).toBeTruthy();
    expect(screen.getByText(/R\$\s?0,00/)).toBeTruthy();
  });

  it('confirmar já traz a data informada e grava como paga', async () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pagamento' }));
    const janela = screen.getByRole('dialog');
    expect((within(janela).getByLabelText('Data de Pagamento') as HTMLInputElement).value).toBe('2026-12-20');
    fireEvent.click(within(janela).getByRole('button', { name: /Confirmar Pagamento/ }));
    await vi.waitFor(() => expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', dam_paid: true, dam_paid_at: '2026-12-20' })));
  });

  it('devolver pergunta antes e tira da revisão', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Devolver' }));
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Devolver' }));
    expect(mutate).toHaveBeenCalledWith({ id: 'a', dam_revisao_em: null, dam_revisao_por: null, dam_revisao_pago_em: null, dam_receipt_url: null });
  });

  it('sem nada em revisão, a tela é a de sempre', () => {
    servicos = [{ ...base, id: 'b' }];
    abrir();
    expect(screen.queryByText(/para confirmar/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Marcar como Paga' })).toBeTruthy();
  });
});
