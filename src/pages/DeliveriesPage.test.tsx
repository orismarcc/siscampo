import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';

// Pessoas e números inventados.
const b = vi.hoisted(() => ({ fez: [] as any[], pedidos: [] as any[], caiu: false, recusa: null as any, pleno: true, entregas: [] as any[], avisos: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: b.pleno, isCoordenador: !b.pleno }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push([t.title, t.description]); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('@/integrations/supabase/client', () => {
  const lotes = [{ id: 'l1', nome: 'Caju 2026', entregue: 80, reservado: 0, restante: 20, esperam: 0, receberam: 2 }, { id: 'l2', nome: 'Kits 2026', entregue: 0, reservado: 1, restante: 0, esperam: 1, receberam: 0 }]
    .map((l) => ({ tipo_id: l.id === 'l1' ? 't1' : 't2', tipo: l.id === 'l1' ? 'Mudas de Caju' : 'Kit Teste', foto: null, unidade: 'unidade', inicial: l.entregue + l.reservado + l.restante, lugares: 1, primeira: l.entregue ? '2026-03-02' : null, ultima: null, mais_antiga: l.esperam ? '2026-08-11' : null, cinco: l.entregue, fornecedor: null, chegou: '2026-03-01', notas: null, tecnico_id: null, tecnico: null, usa_termo: false, termo_objeto: null, ...l }));
  const painel = { lotes, meses: [{ ano: 2026, mes: 3, n: 2 }], faltam: 1, entregues: 2, atrasadas: 1, mais_antiga: '2026-08-11', sem_lote: 0, sem_termo: 2, alcance: { todos: 10, entrega: 2, servico: 3 }, vezes: [{ lotes: 1, pessoas: 2 }], tipos: [{ id: 't1', nome: 'Mudas de Caju', n: 2 }], lugares: [{ id: 'a1', nome: 'PA Um', todos: 10, receberam: 2 }] };
  const tabelas: Record<string, () => any[]> = {
    settlements: () => [{ id: 'a1', name: 'PA Um' }], demand_types: () => [{ id: 't1', name: 'Mudas de Caju', category: 'entregas', is_active: true }, { id: 't2', name: 'Kit Teste', category: 'entregas', is_active: true }],
    producers: () => [{ id: 'p1', name: 'ANA LIMA', phone: '(66) 99999-9999', settlements: { name: 'PA Um' } }, { id: 'p2', name: 'BENTO REIS', phone: null, settlements: { name: 'PA Um' } }],
    delivery_lot_summary: () => lotes.map((l) => ({ id: l.id, name: l.nome, demand_type_id: l.tipo_id, unit: 'unidade', initial_quantity: l.inicial, remaining_quantity: l.restante })),
    deliveries: () => b.entregas, delivery_documents: () => [],
  };
  const consulta = (ler: () => any) => {
    const filtro: Record<string, any> = {}; let um = false, acao: any = null;
    const rodar = () => { let r: any; try { r = ler(); } catch (error) { return { data: null, error }; } if (acao) { b.fez.push([...acao, { ...filtro }]); return { data: um ? { id: filtro.id } : [{ id: filtro.id }], error: null }; }
      if (Array.isArray(r)) r = r.filter((x) => Object.entries(filtro).every(([k, v]) => (Array.isArray(v) ? v.includes(x[k]) : x[k] === undefined || x[k] === v))); return { data: um && Array.isArray(r) ? r[0] ?? null : r, error: null }; };
    const c: any = { update: (v: unknown) => { acao = ['mudar', v]; return c; }, insert: (v: unknown) => { acao = ['criar', v]; return c; }, delete: () => { acao = ['excluir']; return c; }, eq: (k: string, v: unknown) => { filtro[k] = v; return c; }, in: (k: string, v: unknown) => { filtro[k] = v; return c; }, then: (ok: any, nao: any) => Promise.resolve(rodar()).then(ok, nao) };
    for (const n of ['select', 'order', 'range', 'abortSignal', 'limit', 'not', 'is']) c[n] = () => c;
    for (const n of ['single', 'maybeSingle']) c[n] = () => { um = true; return c; };
    return c;
  };
  return { supabase: { from: (t: string) => consulta(tabelas[t] ?? (() => [])), rpc: (nome: string, a: any) => consulta(() => {
    if (nome === 'entregas_painel') { if (b.caiu) throw { message: 'caiu' }; return painel; }
    if (nome === 'entregas_do_lote') return { dias: [{ dia: '2026-03-02', n: 2, q: 80 }], pessoas: [{ q: 40, n: 2 }], lugares: [{ id: 'a1', nome: 'PA Um', pessoas: 2, q: 80 }] };
    if (nome === 'entregas_lista') { b.pedidos.push(a._filtros); const l = b.entregas.filter((e) => (!a._filtros.busca || e.producers.name.toLowerCase().includes(a._filtros.busca.toLowerCase())) && (!a._filtros.produtor || e.producer_id === a._filtros.produtor) && (!a._filtros.situacao || (a._filtros.situacao === 'falta') === (e.status === 'pending')));
      return { total: l.length, faltam: 0, pessoas: l.length, itens: l.map((e) => ({ id: e.id, produtor_id: e.producer_id, produtor: e.producers.name, tipo: e.demand_types.name, foto: null, lotes: [{ id: 'l1', nome: 'Caju 2026', q: 40, unidade: 'unidade' }], q: 40, lugar_id: 'a1', lugar: 'PA Um', feita: e.status === 'completed', dia: '2026-03-02', marcada: null, termo: false })) }; }
    if (nome === 'salvar_entregas') { if (b.recusa) throw b.recusa; b.fez.push(['salvar', a._entregas]); return ['e1']; }
    return [];
  }) } };
});
import DeliveriesPage from './DeliveriesPage';
import './EntregasAntiga';

const E = (id: string, p: string, nome: string, x = {}) => ({ id, producer_id: p, demand_type_id: 't1', settlement_id: 'a1', quantity: 40, notes: 'obs', delivery_date_start: null, delivery_date_end: null, status: 'completed', completed_at: '2026-03-02T12:00:00+00:00', created_at: '2026-03-01T12:00:00+00:00', creator: null, producers: { id: p, name: nome, phone: p === 'p1' ? '(66) 99999-9999' : null }, demand_types: { name: 'Mudas de Caju', foto_path: null }, settlements: { name: 'PA Um' }, delivery_items: [{ id: `i${id}`, lot_id: 'l1', quantity: 40, delivery_lots: { name: 'Caju 2026', unit: 'unidade', usa_termo_padrao: false, termo_objeto: null } }], ...x });
const Onde = () => { const l = useLocation(), nav = useNavigate(); return <><output>{l.pathname + l.search}</output><button onClick={() => nav(-1)}>voltar do celular</button></>; };
const abrir = (u = '/deliveries') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><DeliveriesPage /><Onde /></MemoryRouter></QueryClientProvider>);
const onde = () => document.querySelector('output')!.textContent;
const clicar = (n: string | RegExp, em: HTMLElement = document.body) => fireEvent.click(within(em).getByRole('button', { name: n }));

beforeEach(() => { localStorage.clear(); Object.assign(b, { fez: [], pedidos: [], caiu: false, recusa: null, pleno: true, avisos: [], entregas: [E('e1', 'p1', 'ANA LIMA'), E('e2', 'p2', 'BENTO REIS', { status: 'pending', completed_at: null })] }); });

describe('Entregas', () => {
  it('mostra os lotes, abre um por dentro e o Voltar do celular retorna', async () => {
    abrir();
    fireEvent.click((await screen.findByText('Caju 2026')).closest('.ent-lote')!);
    expect(await screen.findByRole('heading', { name: 'Caju 2026' })).toBeInTheDocument();
    expect(onde()).toBe('/deliveries?lote=l1');
    expect(await screen.findByText('Como o lote foi saindo')).toBeInTheDocument();
    clicar('voltar do celular');
    expect(await screen.findByRole('heading', { name: 'Entregas' })).toBeInTheDocument();
  });
  it('a busca nunca vai para o endereço', async () => {
    abrir('/deliveries?aba=lista');
    fireEvent.change(await screen.findByLabelText('Buscar entregas'), { target: { value: 'ana' } });
    await waitFor(() => expect(b.pedidos.at(-1).busca).toBe('ana'));
    expect(await screen.findByText('1 entrega para 1 pessoa')).toBeInTheDocument();
    expect(onde()).toBe('/deliveries?aba=lista');
  });
  it('o endereço antigo das Análises abre a lista já filtrada', async () => {
    abrir('/deliveries?aba=realizadas&ano=2026&mes=3&assentamento=a1');
    await screen.findByText('1 entrega para 1 pessoa');
    expect(b.pedidos.at(-1)).toMatchObject({ situacao: 'entregue', ano: '2026', mes: '3', assentamento: 'a1' });
  });
  it('editar leva os lotes que já estavam na entrega', async () => {
    abrir('/deliveries?detail=e1');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByLabelText('Quantidade')).toHaveValue(40);
    expect(within(d).getByText('Pode usar 60 mudas')).toBeInTheDocument();
    clicar('Salvar', d);
    await waitFor(() => expect(b.fez).toHaveLength(1));
    expect(b.fez[0][1]).toEqual([expect.objectContaining({ id: 'e1', produtor: 'p1', tipo: 't1', itens: [{ lote: 'l1', q: 40 }], notas: 'obs', dia: '2026-03-02' })]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('se o banco recusa, diz o motivo e guarda o que foi digitado', async () => {
    b.recusa = { message: 'Entrega: este produtor já está no lote "Caju 2026".' };
    abrir('/deliveries?lote=l1');
    fireEvent.click(await screen.findByRole('button', { name: 'Entregar deste lote' }));
    const d = await screen.findByRole('dialog');
    fireEvent.change(await within(d).findByLabelText('Quem vai receber'), { target: { value: 'ana' } });
    clicar(/ANA LIMA/, d);
    clicar('Cadastrar entrega', d);
    expect(await within(d).findByText('Informe a quantidade.')).toBeInTheDocument();
    fireEvent.change(within(d).getByLabelText('Quantidade'), { target: { value: '7' } });
    clicar('Cadastrar entrega', d);
    await waitFor(() => expect(b.avisos.at(-1)?.[1]).toBe('Este produtor já está no lote "Caju 2026".'));
    expect(within(d).getByLabelText('Quantidade')).toHaveValue(7);
  });
  it('marca como entregue com o dia escolhido', async () => {
    abrir('/deliveries?detail=e2');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar como entregue' }));
    fireEvent.change(await screen.findByLabelText('Dia da entrega'), { target: { value: '2026-04-05' } });
    clicar('Confirmar entrega');
    await waitFor(() => expect(b.fez).toHaveLength(1));
    expect(b.fez[0][1]).toMatchObject({ status: 'completed', completed_at: '2026-04-05T12:00:00.000Z' });
  });
  it('Coordenador não vê o botão de excluir', async () => {
    b.pleno = false; abrir('/deliveries?detail=e1');
    await screen.findByRole('button', { name: 'Editar' });
    expect(screen.queryByRole('button', { name: 'Excluir esta entrega' })).toBeNull();
  });
  it('entrega que não existe mais e falha de carga têm aviso', async () => {
    abrir('/deliveries?detail=nada');
    expect(await screen.findByText('Esta entrega não existe mais.')).toBeInTheDocument();
    b.caiu = true; abrir();
    expect(await screen.findByText(/Nada foi apagado/)).toBeInTheDocument();
  });
  it('a tela antiga continua disponível', async () => {
    localStorage.setItem('siscampo:entregas', 'antiga'); abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Usar Entregas nova' }));
    expect(await screen.findByText('Caju 2026')).toBeInTheDocument();
  });
});
