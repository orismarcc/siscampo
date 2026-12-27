import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Pessoas e números inventados.
const b = vi.hoisted(() => ({ assistente: false, caiu: false, recusa: '', voltam: 0, itens: [] as any[], fez: [] as any[], avisos: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAssistente: b.assistente }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push(t); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./FilasAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/integrations/supabase/client', () => {
  const t = (id: string, nome: string) => ({ id, nome, grupo: 'patrulha_mecanizada', maquina: null, foto: null });
  const o = (id: string, nome: string, ativo: boolean, tipos: unknown[], feitos = 0) => ({ id, nome, ativo, recebe: ativo, feitos, ultimo: null, tipos, lugares: [] });
  const operadores = [o('ana', 'Ana Exemplo', true, [t('pc', 'PC')], 3), o('caio', 'Caio Modelo', true, [t('gr', 'Grade')]), o('beto', 'Beto Teste', false, [t('pc', 'PC')], 9), o('davi', 'Davi Amostra', false, [], 2)];
  const responder = (nome: string, a: any) => {
    if (nome === 'fila_dos_operadores') { if (b.caiu) throw { message: 'caiu' }; return { ano: 2026, operadores, itens: b.itens }; }
    b.fez.push([nome, a]);
    if (b.recusa) throw { message: b.recusa };
    if (nome === 'passar_atendimentos') { const antes = b.itens.filter((i) => a._ids.includes(i.id)).map((i) => ({ id: i.id, operador: i.operador, maquina: null })); b.itens = b.itens.map((i) => (a._ids.includes(i.id) ? { ...i, operador: a._para } : i)); return antes; }
    return b.voltam;
  };
  const rpc = (nome: string, a: any) => { const p: any = Promise.resolve().then(() => { try { return { data: responder(nome, a), error: null }; } catch (error) { return { data: null, error }; } }); p.abortSignal = () => p; return p; };
  return { supabase: { rpc, storage: { from: () => ({ createSignedUrls: async () => ({ data: [], error: null }) }) } } };
});
import FieldServicesPage from './FieldServicesPage';

const I = (id: string, operador: string | null, x = {}) => ({ id, operador, situacao: 'pending', produtor: `Produtor ${id}`, tipo_id: 'pc', tipo: 'PC', grupo: 'patrulha_mecanizada', maquina: null, foto: null, lugar_id: 'l1', lugar: 'PA Um', pedido: '2026-03-01', pago: 'dam', pago_em: '2026-04-01', lat: null, lng: null, ...x });
const Onde = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
const abrir = (u = '/field-services') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><FieldServicesPage /><Onde /></MemoryRouter></QueryClientProvider>);
const clicar = (n: string | RegExp, em: HTMLElement = document.body) => fireEvent.click(within(em).getByRole('button', { name: n }));
const janela = () => screen.getByRole('dialog');

beforeEach(() => { localStorage.clear(); Object.assign(b, { assistente: false, caiu: false, recusa: '', voltam: 0, fez: [], avisos: [], itens: [I('1', 'ana', { situacao: 'in_progress' }), I('2', 'beto'), I('3', 'beto', { lugar_id: 'l2', lugar: 'PA Dois' }), I('4', null, { pago: 'posto' })] }); });

describe('Atendimentos por operador', () => {
  it('avisa quantos estão sem quem atenda e abre a fila certa', async () => {
    abrir();
    expect(await screen.findByText('Prontos, mas sem quem atenda')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Fila de Ana Exemplo' })).toBeInTheDocument();
    expect(screen.queryByText('Davi Amostra')).toBeNull();
    clicar('Ver mais 1 desativado sem fila');
    expect(screen.getByText('2 feitos em 2026')).toBeInTheDocument();
    clicar(/^Com operador desativado/);
    expect(screen.getByRole('heading', { name: 'Fila de Beto Teste' })).toBeInTheDocument();
    expect(document.querySelector('output')!.textContent).toBe('/field-services?operador=beto');
    clicar(/^Sem operador nenhum/);
    expect(screen.getByRole('heading', { name: 'Sem operador' })).toBeInTheDocument();
  });

  it('passa todos do desativado só depois de escolher a pessoa, e desfaz', async () => {
    abrir('/field-services?operador=beto');
    fireEvent.click(await screen.findByRole('button', { name: 'Passar para outro' }));
    expect(within(janela()).getAllByRole('checkbox', { checked: true })).toHaveLength(2);
    clicar('Escolher quem vai (2 marcados)', janela());
    expect(within(janela()).getByRole('radio', { name: /Caio Modelo/ })).toBeDisabled();
    expect(within(janela()).getByRole('button', { name: 'Escolha uma pessoa' })).toBeDisabled();
    expect(b.fez).toEqual([]);
    fireEvent.click(within(janela()).getByRole('radio', { name: /Ana Exemplo/ }));
    clicar('Passar 2 para Ana Exemplo', janela());
    await waitFor(() => expect(b.avisos[0]?.title).toBe('2 passados para Ana Exemplo'));
    expect(b.fez).toEqual([['passar_atendimentos', { _ids: ['2', '3'], _para: 'ana' }]]);
    expect(await screen.findByRole('heading', { name: 'Fila de Ana Exemplo' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    b.voltam = 1;
    act(() => b.avisos[0].action.props.onClick());
    await waitFor(() => expect(b.avisos[1]?.title).toBe('1 de 2 voltaram'));
    expect(b.fez[1]).toEqual(['desfazer_passagem', { _antes: [{ id: '2', operador: 'beto', maquina: null }, { id: '3', operador: 'beto', maquina: null }], _de: 'ana' }]);
  });

  it('recusa do banco aparece na janela e nada se perde', async () => {
    b.recusa = 'Atendimento: um deles já está com um operador ativo. Confira a lista e tente de novo.';
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Escolher operador' }));
    clicar('Marcar todos de PA Um', janela());
    clicar('Escolher quem vai (2 marcados)', janela());
    fireEvent.click(within(janela()).getByRole('radio', { name: /Ana Exemplo/ }));
    clicar('Passar 2 para Ana Exemplo', janela());
    expect(await within(janela()).findByRole('alert')).toHaveTextContent('Nada foi passado. Um deles já está com um operador ativo.');
  });

  it('trocar o filtro começa a marcação de novo', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Escolher operador' }));
    clicar('Marcar todos de PA Dois', janela());
    clicar('Sem operador', janela());
    expect(within(janela()).getByRole('button', { name: 'Marque pelo menos um' })).toBeDisabled();
    expect(within(janela()).getAllByRole('checkbox')).toHaveLength(1);
  });

  it('o Assistente de Campo consulta, mas não tem botão de passar', async () => {
    b.assistente = true;
    abrir('/field-services?operador=beto');
    expect(await screen.findByRole('heading', { name: 'Fila de Beto Teste' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Passar|Escolher operador/ })).toBeNull();
    clicar(/Produtor 2/);
    expect(within(janela()).getByText('DAM paga em 01/04/2026')).toBeInTheDocument();
    expect(within(janela()).queryByRole('button', { name: /Escolher|Abrir/ })).toBeNull();
  });

  it('a lista mostra o texto antes de sair', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Mandar a lista' }));
    expect(janela()).toHaveTextContent('1. Produtor 1, PA Um, PC (em execução)');
  });

  it('fica verde quando ninguém falta; sem internet avisa; e a tela antiga continua disponível', async () => {
    b.itens = [I('1', 'ana')];
    const { unmount } = abrir();
    expect(await screen.findByText('Todos os prontos têm quem atenda')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mais opções' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Usar a tela antiga' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usar a tela nova' }));
    expect(await screen.findByText('Todos os prontos têm quem atenda')).toBeInTheDocument();
    unmount(); b.caiu = true; abrir();
    expect(await screen.findByText(/Não foi possível carregar as filas/)).toBeInTheDocument();
  });
});
