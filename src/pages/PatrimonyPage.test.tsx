/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Bens, lugares e pessoas inventados.
const b = vi.hoisted(() => ({ assistente: false, apaga: true, caiu: false, recusa: '', fez: [] as any[], avisos: [] as any[], bens: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isAssistente: b.assistente, canDelete: b.apaga }) }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push(t); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./PatrimonioAntigo', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/integrations/supabase/client', () => {
  const cartao = (nome: string, l: any[]) => ({ id: l[0].id, nome, tipo: 'Móvel', n: l.length, num: l[0].patrimony_number, menor: 100, maior: 100, sem_valor: 0, sem_lugar: l.filter((x) => !x.location).length, atencao: 0, foto: null });
  const rpcs: any = {
    patrimonio_estante: ({ _filtros: f }: any) => { if (b.caiu) throw { message: 'caiu' }; const v = b.bens.filter((x) => !x.written_off && (f.situacao !== 'sem_lugar' || !x.location)), nomes = [...new Set(v.map((x) => x.name))]; return { resumo: { n: b.bens.length, valor: 300, sem_valor: 0, atual: 0, com_atual: 0, baixados: 0 }, tipos: [{ nome: 'Móvel', n: b.bens.length, valor: 300 }], anos: [2020], abas: { Móvel: v.length }, bens: v.length, total: nomes.length, cartoes: nomes.map((n) => cartao(n, v.filter((x) => x.name === n))) }; },
    patrimonio_unidades: ({ _filtros: f }: any) => { const l = b.bens.filter((x) => x.name === f.nome && (f.situacao !== 'sem_lugar' || !x.location)); return { total: l.length, valor: 100 * l.length, itens: l.map((x) => ({ id: x.id, num: x.patrimony_number, lugar: x.location, valor: 100, estado: x.condition })) }; },
    patrimonio_sugestoes: () => ({ lugares: ['Galpão Azul', 'Sede'], pessoas: [{ nome: 'Rute Exemplo', telefone: '66900000000' }] }),
    mudar_bem_de_lugar: (a: any) => { b.fez.push(['mudar', a]); if (b.recusa) throw { message: b.recusa }; const x = b.bens.find((y) => y.id === a._bem), antes = { lugar: x.location, responsavel: x.responsible_name, telefone: null, estado: x.condition }; b.bens = b.bens.map((y) => (y === x ? { ...x, location: a._lugar, responsible_name: a._responsavel, condition: a._estado || null } : y)); return antes; },
    desfazer_mudanca_do_bem: (a: any) => { b.fez.push(['desfazer', a]); return true; },
  };
  const promessa = (ler: () => any) => { const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve().then(() => { try { return { data: ler(), error: null }; } catch (error) { return { data: null, error }; } }).then(ok, no) : () => c) }); return c; };
  const from = (t: string) => { let id = '', novo: any = null, apagar = false; const ler = () => { if (t !== 'patrimony') return []; if (novo && !id) { const x = { ...b.bens[0], id: 'novo', ...novo }; b.fez.push(['criar', novo]); b.bens = [...b.bens, x]; return x; } if (novo) { b.fez.push(['editar', id, novo]); b.bens = b.bens.map((x) => (x.id === id ? { ...x, ...novo } : x)); } const x = b.bens.find((y) => y.id === id) ?? null; if (apagar) { b.fez.push(['apagar', id]); b.bens = b.bens.filter((y) => y !== x); } return x; };
    const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => promessa(ler).then(ok, no) : (...a: any[]) => { if (k === 'eq') id = a[1]; if (k === 'update' || k === 'insert') novo = a[0]; if (k === 'delete') apagar = true; return c; }) }); return c; };
  return { supabase: { rpc: (n: string, a: any) => promessa(() => rpcs[n](a)), from, auth: { getUser: async () => ({ data: { user: { id: 'eu' } } }) }, storage: { from: () => ({}) } } };
});
import PatrimonyPage from './PatrimonyPage';

const B = (id: string, name: string, x = {}) => ({ id, name, patrimony_number: `N-${id}`, patrimony_number_state: null, description: null, value: 100, current_value: null, category: 'Móvel', acquisition_date: '2020-01-01', location: null, responsible_name: null, responsible_phone: null, condition: null, written_off: false, image_url: null, image_url_2: null, image_url_3: null, latitude: null, longitude: null, chassis: null, notes: null, created_at: null, ...x });
const Onde = () => { const l = useLocation(); return <output>{decodeURIComponent(l.pathname + l.search)}</output>; }, onde = () => document.querySelector('output')!.textContent;
const abrir = (u = '/patrimony') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><PatrimonyPage /><Onde /></MemoryRouter></QueryClientProvider>);
const botao = (n: string | RegExp) => screen.findByRole('button', { name: n }), clicar = async (n: string | RegExp) => { fireEvent.click(await botao(n)); };
beforeEach(() => { localStorage.clear(); Object.assign(b, { assistente: false, apaga: true, caiu: false, recusa: '', fez: [], avisos: [], bens: [B('1', 'Cadeira'), B('2', 'Cadeira', { location: 'Sede' }), B('3', 'Mesa', { location: 'Sede', condition: 'bom' })] }); });

describe('Patrimônio', () => {
  it('junta os de mesmo nome e vai do cartão até a ficha e volta', async () => {
    abrir(); await clicar(/2 unidades.*Cadeira/);
    expect(await screen.findByText('Nº N-1')).toBeInTheDocument(); expect(onde()).toBe('/patrimony?nome=Cadeira&do=Móvel');
    await clicar(/Nº N-2/); expect(await screen.findByText('Nº municipal N-2')).toBeInTheDocument();
    await clicar('Fechar'); expect(await screen.findByText('Nº N-1')).toBeInTheDocument();
    await clicar('Fechar'); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull()); expect(onde()).toBe('/patrimony');
  });
  it('por dentro do cartão vale o mesmo filtro da tela', async () => {
    abrir('/patrimony?situacao=sem_lugar'); expect(await screen.findByText('1 bem sem lugar informado')).toBeInTheDocument();
    await clicar(/Cadeira/); expect(await screen.findByText('Nº municipal N-1')).toBeInTheDocument();
  });
  it('a busca não vai para o endereço', async () => {
    abrir(); fireEvent.change(await screen.findByLabelText('Buscar bem'), { target: { value: 'Rute Exemplo' } });
    await new Promise((r) => setTimeout(r, 320)); expect(onde()).toBe('/patrimony');
  });
  it('diz onde está tocando nas sugestões, e desfaz', async () => {
    abrir('/patrimony?bem=1'); await clicar('Dizer onde está');
    expect(await botao('Guardar')).toBeDisabled();
    await clicar('Galpão Azul'); await clicar('Rute Exemplo'); expect(screen.getByLabelText('WhatsApp da pessoa')).toHaveValue('66900000000');
    await clicar('Bom'); await clicar('Guardar');
    await waitFor(() => expect(b.avisos[0]?.title).toBe('Guardado'));
    expect(b.fez[0][1]).toMatchObject({ _bem: '1', _lugar: 'Galpão Azul', _responsavel: 'Rute Exemplo', _telefone: '66900000000', _estado: 'bom' });
    expect(await botao('Mudar de lugar')).toBeInTheDocument();
    act(() => b.avisos[0].action.props.onClick()); await waitFor(() => expect(b.avisos[1]?.title).toBe('Desfeito. O bem voltou como estava.'));
    expect(b.fez[1][1]).toEqual({ _mudanca: b.fez[0][1]._mudanca, _antes: { lugar: null, responsavel: null, telefone: null, estado: null } });
  });
  it('recusa fica na janela; enviar igual repete o número, enviar diferente não', async () => {
    b.recusa = 'Patrimônio: este bem não existe mais. A lista foi atualizada.'; abrir('/patrimony?bem=1'); await clicar('Dizer onde está'); await clicar('Sede'); await clicar('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi guardado. Este bem não existe mais.');
    await clicar('Guardar'); await waitFor(() => expect(b.fez).toHaveLength(2));
    await waitFor(async () => expect(await botao('Guardar')).toBeEnabled()); await clicar('Ruim'); await clicar('Guardar'); await waitFor(() => expect(b.fez).toHaveLength(3));
    const n = b.fez.map((x) => x[1]._mudanca); expect(n[1]).toBe(n[0]); expect(n[2]).not.toBe(n[0]);
  });
  it('trocar a pessoa não deixa o telefone da outra', async () => {
    abrir('/patrimony?bem=1'); await clicar('Dizer onde está'); await clicar('Rute Exemplo');
    fireEvent.change(screen.getByLabelText('Quem responde por ele?'), { target: { value: 'Nilo Modelo' } }); expect(screen.getByLabelText('WhatsApp da pessoa')).toHaveValue('');
  });
  it('dar baixa pede confirmação e só muda isso', async () => {
    abrir('/patrimony?bem=3'); await clicar('Dar baixa'); expect(b.fez).toEqual([]);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Dar baixa' }));
    await waitFor(() => expect(b.fez).toEqual([['editar', '3', { written_off: true }]])); expect(await botao('Desfazer a baixa')).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Mudar de lugar' })).toBeNull();
  });
  it('excluir só para quem pode, com confirmação', async () => {
    const t = abrir('/patrimony?bem=3'); await clicar('Excluir'); fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(b.fez).toEqual([['apagar', '3']])); await waitFor(() => expect(onde()).toBe('/patrimony')); t.unmount();
    b.apaga = false; abrir('/patrimony?bem=1'); await botao('Dar baixa'); expect(screen.queryByRole('button', { name: 'Excluir' })).toBeNull();
  });
  it('editar sem mexer mantém o valor e não toca no lugar', async () => {
    b.bens = [B('9', 'Trator', { value: 206400, location: 'Sede' })]; abrir('/patrimony?bem=9'); await clicar('Editar dados'); await screen.findByText('Editar Bem');
    fireEvent.submit(document.querySelector('form')!); await waitFor(() => expect(b.fez).toHaveLength(1)); expect(b.fez[0][2].value).toBe(206400); expect(b.fez[0][2]).not.toHaveProperty('location');
  });
  it('Assistente só consulta', async () => {
    b.assistente = true; abrir('/patrimony?bem=1'); await screen.findByText('Nº municipal N-1');
    for (const n of ['Novo bem', 'Dizer onde está', 'Editar dados', 'Dar baixa', 'Excluir']) expect(screen.queryByRole('button', { name: n, hidden: true })).toBeNull();
  });
  it('avisa quando não carrega, e vai à tela antiga e volta', async () => {
    b.caiu = true; const t = abrir(); expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi apagado'); b.caiu = false; await clicar('Tentar de novo'); await screen.findByText('Valor dos bens'); t.unmount();
    localStorage.setItem('siscampo:patrimonio', 'antigo'); abrir(); await clicar('Usar a tela nova'); expect(await screen.findByText('Valor dos bens')).toBeInTheDocument(); expect(localStorage.getItem('siscampo:patrimonio')).toBe('novo');
  });
  it('bem que não existe mais', async () => { abrir('/patrimony?bem=sumiu'); expect(await screen.findByText('Este bem não existe mais.')).toBeInTheDocument(); });
});
