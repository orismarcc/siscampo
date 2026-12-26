import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { chaveDoDia, outroMes } from '@/lib/calendario';

// Banco inventado: guarda os filtros pedidos e o que foi gravado.
const b = vi.hoisted(() => ({ linhas: {} as Record<string, unknown[]>, pedidos: [] as string[], gravou: [] as unknown[], caiu: false }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => ({ select: () => {
  const f: string[] = [];
  const q: Record<string, unknown> = {};
  for (const n of ['eq', 'gte', 'lt', 'in', 'or']) q[n] = (...a: unknown[]) => { f.push(`${n}:${a.join(':')}`); return q; };
  for (const n of ['order', 'abortSignal']) q[n] = () => q;
  q.range = () => {
    const t = f.join('|'); b.pedidos.push(t);
    const qual = t.includes('completed_at') ? 'feito' : t.includes('created_at') ? 'novo' : t.includes('in_progress') ? 'execucao' : t.includes('or:') ? 'semData' : 'marcado';
    return Promise.resolve(b.caiu ? { data: null, error: new Error('x') } : { data: b.linhas[qual] ?? [], error: null });
  };
  return q;
} }) } }));
vi.mock('@/hooks/useSupabaseData', () => ({ useUpdateService: () => ({ isPending: false, mutate: (v: unknown, o: { onSuccess: () => void }) => { b.gravou.push(v); o.onSuccess(); } }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
import CalendarPage from './CalendarPage';

const hoje = chaveDoDia(new Date()), s = (id: string, nome: string, x: object) => ({ id, status: 'pending', scheduled_date: hoje, producers: { name: nome }, demand_types: { name: 'Grade' }, settlements: { name: 'PA Um' }, ...x });
const abrir = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/calendar']}><CalendarPage /></MemoryRouter></QueryClientProvider>);

describe('Calendário', () => {
  beforeEach(() => {
    localStorage.clear(); Object.assign(b, { pedidos: [], gravou: [], caiu: false });
    b.linhas = { feito: [s('1', 'Ana Inventada', { status: 'completed', completed_at: new Date().toISOString() })], marcado: [s('2', 'Rui Inventado', { appointment_date: hoje })], semData: [s('3', 'Eva Inventada', { appointment_date: null })] };
  });
  it('abre no dia de hoje, com a luz em volta e a lista do dia', async () => {
    abrir();
    const dia = await screen.findByRole('button', { name: /1 serviço feito, 1 marcado/ });
    expect(dia).toHaveAttribute('aria-current', 'date');
    expect(dia.querySelector('.vivo-contorno.sempre')).not.toBeNull();
    expect(document.querySelectorAll('.cal-dia .vivo-contorno')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Rui Inventado/ })).toBeInTheDocument();
  });
  it('pede ao banco só o mês aberto', async () => {
    abrir();
    await screen.findByRole('button', { name: /Ana Inventada/ });
    const mes = hoje.slice(0, 7);
    expect(b.pedidos).toHaveLength(4);
    expect(b.pedidos).toContain(`in:status:pending,proximo|gte:appointment_date:${mes}-01|lt:appointment_date:${outroMes(mes, 1)}-01`);
  });
  it('marca quem não tinha data no dia escolhido', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar um atendimento neste dia' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Eva Inventada/ }));
    expect(b.gravou).toEqual([]); // escolher não grava: só o botão grava
    fireEvent.click(screen.getByRole('button', { name: 'Marcar Eva Inventada' }));
    expect(b.gravou).toEqual([{ id: '3', appointment_date: hoje }]);
  });
  it('tirar a data mexe só na data, e o finalizado não pode ser desmarcado', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Ana Inventada/ }));
    expect(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Abrir o atendimento' })).toHaveAttribute('href', '/services?detail=1');
    expect(screen.queryByRole('button', { name: 'Tirar a data' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Rui Inventado/, hidden: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar a data' }));
    expect(b.gravou).toEqual([{ id: '2', appointment_date: null }]);
  });
  it('sem conexão, avisa e deixa tentar de novo', async () => {
    b.caiu = true; abrir();
    expect(await screen.findByText('Não foi possível carregar o Calendário.')).toBeInTheDocument();
    b.caiu = false; fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Ana Inventada/ })).toBeInTheDocument());
  });
});
