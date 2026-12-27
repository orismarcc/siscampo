/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Pessoas e atendimentos inventados.
const b = vi.hoisted(() => ({ papel: 'admin', pleno: true, cargo: 'Diretor de Campo' as string | null, foto: null as string | null, ok: true, fez: [] as any[], avisos: [] as any[], servicos: [] as any[], caiu: false, cpfCaiu: false, consultas: [] as string[], ids: [] as string[], enviou: null as File | null, avi: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({
  profile: { name: 'Rute Exemplo', email: 'rute@exemplo.test', job_title: b.cargo, avatar_url: b.foto }, hasRole: (r: string) => r === b.papel, isFullAdmin: b.pleno,
  updateProfile: async (d: any) => { b.fez.push(d); return { success: b.ok }; }, updatePassword: async (s: string) => { b.fez.push({ senha: s.length }); return { success: b.ok }; } }) }));
vi.mock('@/hooks/use-toast', () => { const toast = (x: any) => { b.avisos.push(x); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('./ConfiguracoesAntiga', () => ({ default: ({ usarNova }: { usarNova: () => void }) => <button onClick={usarNova}>Usar a tela nova</button> }));
vi.mock('@/lib/avatar', () => ({ uploadAvatar: async (f: File) => { b.enviou = f; return 'https://exemplo.test/foto'; } }));
vi.mock('@/utils/aviGenerator', async (o) => ({ ...(await o<any>()), generateAVI: async (...a: any[]) => { b.avi.push(a); return new Blob(['x']); } }));
vi.mock('@/integrations/supabase/client', () => {
  const consulta = (tabela: string) => { let de = '', ate = '9', ids: string[] | null = null, um = false;
    const ler = () => { if (b.caiu) throw { message: 'caiu' }; if (tabela === 'rpc') { if (b.cpfCaiu) throw { message: 'sem CPF' }; b.ids.push(...(ids ?? ['TODOS'])); return (ids ?? []).map((id) => ({ id, cpf: '00000000000' })); }
      if (tabela === 'responsible_technicians') return um ? { id: 'rp', name: 'Técnico Padrão', cargo: 'Agrônomo' } : []; return b.servicos.filter((s) => s.completed_at >= de && s.completed_at < ate); };
    const c: any = new Proxy({}, { get: (_, k) => (k === 'then' ? (ok: any, no: any) => Promise.resolve().then(() => { try { return { data: ler(), error: null }; } catch (error) { return { data: null, error }; } }).then(ok, no) : (...a: any[]) => { if (k === 'select') b.consultas.push(a[0]); if (k === 'gte') de = a[1]; if (k === 'lt') ate = a[1]; if (k === 'in') ids = a[1]; if (k === 'maybeSingle') um = true; return c; }) }); return c; };
  return { supabase: { from: consulta, rpc: () => consulta('rpc') } };
});
import SettingsPage from './SettingsPage';
import { fetchAterData } from '@/utils/aterReport';

const ANO = new Date().getFullYear(), MES = new Date().getMonth();
const S = (id: string, ano: number, mes: number, dia: number, x = {}) => ({ id, completed_at: new Date(ano, mes, dia, 23, 30).toISOString(), responsible_technician_id: null, producer_id: 'p' + id, purpose: 'plantio', producers: { name: 'Produtor ' + id, phone: '(66) 99999-9999' }, settlements: { name: 'Modelo' }, demand_types: { name: 'Gradagem', category: 'patrulha_mecanizada' }, ...x });
const Onde = () => <output data-testid="onde">{useLocation().search}</output>;
const abrir = (u = '/settings') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><SettingsPage /><Onde /></MemoryRouter></QueryClientProvider>);
const clicar = async (n: string | RegExp) => { fireEvent.click(await screen.findByRole('button', { name: n })); };
beforeEach(() => {
  localStorage.clear(); window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any;
  Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined });
  Object.assign(b, { papel: 'admin', pleno: true, cargo: 'Diretor de Campo', foto: null, ok: true, fez: [], avisos: [], caiu: false, cpfCaiu: false, consultas: [], ids: [], enviou: null, avi: [],
    servicos: [S('1', ANO, MES, 1), S('2', ANO, MES, 28, { responsible_technician_id: 'r1', responsible_technicians: { id: 'r1', name: 'Ana Técnica', cargo: 'Agrônoma' } }), S('3', ANO - 1, 11, 31), S('4', ANO - 1, 0, 1)] });
});

describe('Configurações: conta', () => {
  it('mostra o crachá e só quem é do escritório pleno vê os documentos', async () => {
    abrir(); expect(screen.getByRole('heading', { name: 'Rute Exemplo' })).toBeInTheDocument(); expect(screen.getByText('Diretor de Campo')).toBeInTheDocument(); expect(await screen.findByText('AVI do mês')).toBeInTheDocument();
  });
  it.each([['operator', 'Operador'], ['motorista', 'Motorista']])('%s vê a conta e nada de documentos nem consulta', async (papel, nome) => {
    Object.assign(b, { papel, pleno: false, cargo: null }); abrir(); expect(screen.getByText(nome)).toBeInTheDocument(); await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText('Documentos para baixar')).toBeNull(); expect(b.consultas).toEqual([]);
  });
  it('salva o nome uma vez só, fecha e volta o endereço', async () => {
    abrir(); await clicar('Editar dados'); expect(screen.getByTestId('onde').textContent).toBe('?ver=dados');
    fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: '  Rute Nova ' } }); const s = screen.getByRole('button', { name: 'Salvar' }); fireEvent.click(s); fireEvent.click(s);
    await waitFor(() => expect(b.avisos).toEqual([{ title: 'Nome atualizado' }])); expect(b.fez).toEqual([{ name: 'Rute Nova' }]); expect(screen.getByTestId('onde').textContent).toBe('');
  });
  it('nome vazio não vai; sem internet, avisa e mantém o que foi escrito', async () => {
    b.ok = false; abrir(); await clicar('Editar dados'); const n = screen.getByLabelText('Nome completo');
    fireEvent.change(n, { target: { value: ' ' } }); await clicar('Salvar'); expect(screen.getByRole('alert')).toHaveTextContent('Escreva o seu nome'); expect(b.fez).toEqual([]);
    fireEvent.change(n, { target: { value: 'Outra' } }); await clicar('Salvar'); expect(await screen.findByText(/não foi guardado/)).toBeInTheDocument(); expect(n).toHaveValue('Outra');
  });
  it('a foto vai sem os dados do lugar; arquivo de outro tipo não vai', async () => {
    abrir(); await clicar('Editar dados'); const campo = screen.getByLabelText('Escolher foto');
    fireEvent.change(campo, { target: { files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] } }); expect(await screen.findByText(/Escolha uma foto/)).toBeInTheDocument(); expect(b.enviou).toBeNull();
    const local = [...'Exif\0\0LUGAR'].map((c) => c.charCodeAt(0)), jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, local.length + 2, ...local, 0xff, 0xda, 0, 2, 1, 2, 0xff, 0xd9]);
    const f = new File([jpg], 'praia.jpg', { type: 'image/jpeg' }); Object.assign(f, { arrayBuffer: async () => jpg.buffer }); fireEvent.change(campo, { target: { files: [f] } });
    await waitFor(() => expect(b.fez).toEqual([{ avatar_url: 'https://exemplo.test/foto' }])); expect(b.enviou!.name).toBe('foto.jpg'); expect(b.enviou!.size).toBe(jpg.length - local.length - 4);
  });
  it('senha curta ou diferente não vai; certa, troca', async () => {
    abrir(); await clicar('Trocar senha'); const d = within(screen.getByRole('dialog')), por = (l: string, v: string) => fireEvent.change(d.getByLabelText(l), { target: { value: v } }), vai = () => fireEvent.click(d.getByRole('button', { name: 'Trocar senha' }));
    por('Nova senha', 'abc'); vai(); expect(d.getByRole('alert')).toHaveTextContent('pelo menos 6'); por('Nova senha', 'inventada'); por('Repita a nova senha', 'inventadx'); vai(); expect(d.getByRole('alert')).toHaveTextContent('diferentes'); expect(b.fez).toEqual([]);
    por('Repita a nova senha', 'inventada'); vai(); vai(); await waitFor(() => expect(b.avisos).toEqual([{ title: 'Senha trocada' }])); expect(b.fez).toEqual([{ senha: 9 }]);
  });
  it('a tela antiga continua a um toque', async () => {
    localStorage.setItem('siscampo:configuracoes', 'antiga'); abrir(); await clicar('Usar a tela nova'); expect(screen.getByText('Configurações')).toBeInTheDocument(); expect(localStorage.getItem('siscampo:configuracoes')).toBe('nova');
  });
});

describe('Configurações: documentos', () => {
  it('conta por mês no horário daqui e baixa só o mês escolhido', async () => {
    abrir(); expect(await screen.findByText('2 atendimentos entram no documento')).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole('group', { name: 'Ano do AVI' })).getByText(String(ANO - 1))); await clicar(/^Dezembro: 1 atendimento/); await clicar('Baixar AVI');
    await waitFor(() => expect(b.avi).toHaveLength(1)); expect(b.avi[0]).toEqual([12, ANO - 1, [{ date: `31/12/${ANO - 1}`, description: 'ASSISTÊNCIA TÉCNICA PARA PLANTIO A PRODUTOR 3 EM MODELO' }]]);
  });
  it('avisa quantos estão sem responsável técnico', async () => { abrir(); expect(await screen.findByText(/^1 está sem responsável informado/)).toBeInTheDocument(); });
  it('falha na conta não vira zero', async () => { b.caiu = true; abrir(); expect((await screen.findAllByText('Não foi possível contar os atendimentos.')).length).toBe(2); expect(screen.queryByText(/Nenhum atendimento finalizado/)).toBeNull(); });
  it('ATER: só o ano pedido, com o CPF pela função do banco e só de quem entra', async () => {
    const g = await fetchAterData(ANO); expect(g.map((x) => [x.technicianName, x.services.length])).toEqual([['Ana Técnica', 1], ['Técnico Padrão', 1]]);
    expect(b.ids.sort()).toEqual(['p1', 'p2']); expect(g[0].services[0].cpf).toBe('000.000.000-00'); expect(b.consultas.join()).not.toMatch(/cpf/);
  });
  it('ATER não sai com CPF em branco quando a leitura falha', async () => { b.cpfCaiu = true; await expect(fetchAterData(ANO)).rejects.toThrow('sem CPF'); });
});
