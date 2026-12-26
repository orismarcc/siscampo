import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Pessoas, CPFs e números inventados.
const b = vi.hoisted(() => ({ fez: [] as any[], pedidos: [] as any[], caiu: false, recusa: false, pleno: true, gente: [] as any[], servicos: [] as any[], entregas: [] as any[], avisos: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: b.pleno, isCoordenador: !b.pleno }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push([t.title, t.description]); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('@/components/ProducerPropertiesSection', () => ({ ProducerPropertiesSection: () => <p>Propriedades</p> }));
vi.mock('@/components/UnificarProdutorDialog', () => ({ UnificarProdutorDialog: ({ onUnificado, atual }: any) => <button onClick={() => onUnificado('p2')}>juntar {atual.name}</button> }));
vi.mock('@/components/mapa/EscolherNoMapaDialog', () => ({ EscolherNoMapaDialog: ({ open }: any) => (open ? <p>mapa aberto</p> : null) }));
vi.mock('@/integrations/supabase/client', () => {
  const erro = { message: 'update or delete on table "producers" violates foreign key constraint', code: '23503' };
  const tabela = (nome: string) => {
    let acao: any = null; const filtro: Record<string, any> = {};
    const rodar = () => {
      if (!acao) {
        const l = nome === 'producers' ? b.gente : nome === 'services' ? b.servicos : nome === 'deliveries' ? b.entregas : nome === 'settlements' ? [{ id: 'l1', name: 'PA Um' }, { id: 'l2', name: 'PA Dois' }] : nome === 'glebas' ? [{ id: 'g1', name: 'Gleba 1', settlement_id: 'l1' }] : [];
        return { data: l.filter((x) => Object.entries(filtro).every(([k, v]) => (Array.isArray(v) ? v.includes(x[k]) : x[k] === v))), error: null };
      }
      if (b.recusa) return { data: null, error: erro };
      b.fez.push([acao[0], ...(acao[1] ? [acao[1]] : []), filtro]);
      if (acao[0] === 'mudar') Object.assign(b.gente.find((x) => x.id === filtro.id), acao[1]);
      if (acao[0] === 'criar') b.gente.push({ ...acao[1], id: 'novo', created_at: '2026-01-01T12:00:00Z' });
      if (acao[0] === 'excluir') { const fora = b.gente.filter((x) => filtro.id.includes(x.id)); b.gente = b.gente.filter((x) => !filtro.id.includes(x.id)); return { data: fora, error: null }; }
      return { data: { id: filtro.id ?? 'novo' }, error: null };
    };
    let um = false;
    const c: any = { insert: (v: unknown) => { acao = ['criar', v]; return c; }, update: (v: unknown) => { acao = ['mudar', v]; return c; }, delete: () => { acao = ['excluir']; return c; }, eq: (k: string, v: unknown) => { filtro[k] = v; return c; }, in: (k: string, v: unknown) => { filtro[k] = v; return c; },
      then: (ok: any, nao: any) => Promise.resolve(rodar()).then((r: any) => (um && Array.isArray(r.data) ? { ...r, data: r.data[0] ?? null } : r)).then(ok, nao) };
    for (const n of ['select', 'order', 'range', 'abortSignal', 'limit']) c[n] = () => c;
    for (const n of ['single', 'maybeSingle']) c[n] = () => { um = true; return c; };
    return c;
  };
  return { supabase: { from: tabela, rpc: (nome: string, a: any) => {
    let ids: string[] | null = null;
    const r = () => {
      if (nome === 'admin_producer_cpfs') return { data: b.gente.filter((x) => !ids || ids.includes(x.id)).map((x) => ({ id: x.id, cpf: x.cpf })), error: null };
      if (nome !== 'produtores_balcao') return { data: [], error: null };
      b.pedidos.push([a._filtros, a._limite]);
      if (b.caiu) return { data: null, error: { message: 'caiu' } };
      const f = a._filtros, l = b.gente.filter((x) => (!f.busca || x.name.toLowerCase().includes(f.busca.toLowerCase())) && (!f.assentamento || x.settlement_id === f.assentamento) && (!f.ids || f.ids.includes(x.id)) && (!f.quadro || x.q === f.quadro));
      return { data: { total: l.length, quadros: { todos: b.gente.length, esperando: 1, no_ano: 1, nunca: 1 }, itens: l.slice(0, a._limite ?? undefined).map((x) => ({ id: x.id, nome: x.name, telefone: x.phone, lugar: 'PA Um', gleba: null, localidade: null, aberto: x.aberto ?? null, abertos: x.aberto ? 1 : 0, ultimo_ano: null, entrega: false, sem_historico: !!x.livre })) }, error: null };
    };
    const c: any = { in: (_: string, v: string[]) => { ids = v; return c; }, abortSignal: () => c, then: (ok: any, nao: any) => Promise.resolve(r()).then(ok, nao) };
    return c;
  } } };
});
import ProducersPage from './ProducersPage';
import './ProdutoresAntigo';

const G = (id: string, name: string, x = {}) => ({ id, name, cpf: ['529', '982', '247', '25'].join(''), phone: '(66) 99999-9999', settlement_id: 'l1', gleba_id: 'g1', location_name: 'SEDE', latitude: null, longitude: null, caf: 'MT77', distribui: null, distribui_outro: null, created_at: '2026-01-01T12:00:00Z', settlements: { name: 'PA Um' }, glebas: { name: 'Gleba 1' }, locations: null, producer_demands: [], ...x });
const sv = (id: string, nome: string, category: string, x = {}) => ({ id, producer_id: 'p1', status: 'completed', scheduled_date: '2026-03-01', completed_at: '2026-03-10T15:00:00+00:00', demand_types: { name: nome, category }, settlements: { name: 'PA Um' }, property: null, ...x });
const Onde = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
const abrir = (u = '/producers') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><ProducersPage /><Onde /></MemoryRouter></QueryClientProvider>);
const onde = () => document.querySelector('output')!.textContent;
const ficha = (nome = 'ANA LIMA') => screen.findByRole('dialog', { name: nome });
const clicar = (n: string | RegExp, em: HTMLElement = document.body) => fireEvent.click(within(em).getByRole('button', { name: n }));

beforeEach(() => {
  localStorage.clear();
  Object.assign(b, { fez: [], pedidos: [], caiu: false, recusa: false, pleno: true, avisos: [], entregas: [],
    gente: [G('p1', 'ANA LIMA', { q: 'esperando', aberto: { estado: 'pending', servico: 'PC' } }), G('p2', 'BENTO REIS', { q: 'no_ano', phone: null }), G('p3', 'CÉLIA SÁ', { q: 'nunca', livre: true, distribui: ['feiras'] }), G('p4', 'DAVI MELO', { q: 'nunca' })],
    servicos: [sv('s1', 'PC', 'patrulha_mecanizada', { worked_area: 2.5, worked_hours: 5 }), sv('s2', 'Grade', 'patrulha_mecanizada', { worked_area: 4, worked_hours: 3, completed_at: '2026-05-10T15:00:00+00:00' }), sv('s3', 'PC', 'patrulha_mecanizada', { status: 'pending', completed_at: null, dam_issued: true, dam_issued_at: '2020-01-01' })] });
});

describe('Produtores no balcão', () => {
  it('digitar e abrir a ficha antes de a busca terminar não fecha a ficha', async () => {
    abrir('/producers?so=todos');
    await screen.findByRole('button', { name: 'Ver ficha de ANA LIMA' });
    fireEvent.change(screen.getByLabelText('Quem você procura?'), { target: { value: 'ana' } });
    clicar('Ver ficha de ANA LIMA');
    await ficha();
    await waitFor(() => expect(b.pedidos.some(([f]) => f.busca === 'ana')).toBe(true));
    expect(onde()).toBe('/producers?so=todos&produtor=p1');
    expect(screen.getByRole('dialog', { name: 'ANA LIMA' })).toBeTruthy();
  });
  it('parada, mostra só os últimos; a busca vai ao banco e não vai para o endereço', async () => {
    abrir();
    expect(await screen.findByText('Cadastrados por último')).toBeTruthy();
    expect(b.pedidos[0]).toEqual([{ ordem: 'novos' }, 3]);
    fireEvent.change(screen.getByLabelText('Quem você procura?'), { target: { value: 'ana' } });
    expect(await screen.findByText('1 produtor')).toBeTruthy();
    expect(document.querySelector('mark')!.textContent).toBe('ANA');
    expect(screen.getByText('Esperando: PC')).toBeTruthy();
    expect(onde()).toBe('/producers');
  });
  it('quadro e assentamento filtram e ficam no endereço', async () => {
    abrir('/producers?assentamento=l1');
    expect(await screen.findByText('4 produtores')).toBeTruthy();
    clicar(/Nunca atendidos/);
    expect(await screen.findByText('2 produtores')).toBeTruthy();
    expect(onde()).toBe('/producers?assentamento=l1&so=nunca');
    expect(screen.getByLabelText('Gleba')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Assentamento'), { target: { value: 'l2' } });
    expect(await screen.findByText(/Ninguém encontrado/)).toBeTruthy();
  });
  it('a ficha mostra a medida de cada atendimento, a soma, e a linha abre o atendimento', async () => {
    abrir('/producers?produtor=p1');
    const f = await ficha();
    const soma = await within(f).findByRole('region', { name: 'Soma do que foi finalizado' });
    const linhas = [...f.querySelectorAll('.pro-passo')].map((x) => x.textContent!);
    expect(linhas[0]).toContain('Grade'); expect(linhas[0]).toContain('4 hectares'); expect(linhas[0]).toContain('3 horas');
    expect(linhas[1]).toContain('2,5 hectares'); expect(linhas[1]).toContain('5 horas');
    expect(linhas[2]).toContain('DAM em atraso');
    expect(soma.textContent).toContain('PC 1 vez2,5 hectares, 5 horas');
    expect([...soma.querySelectorAll('.vivo-casas p')].length).toBe(2);
    expect(within(f).queryByRole('button', { name: 'Excluir' })).toBeNull();
    fireEvent.click(f.querySelectorAll('.pro-passo')[1]);
    expect(onde()).toBe('/services?detail=s1');
  });
  it('entrega abre a entrega; pedido novo já leva o produtor', async () => {
    b.entregas = [{ id: 'e1', producer_id: 'p1', status: 'completed', created_at: '2026-06-01T12:00:00Z', completed_at: '2026-06-02T12:00:00Z', quantity: 40, demand_types: { name: 'Mudas' }, delivery_items: [] }];
    const t = abrir('/producers?produtor=p1');
    await waitFor(() => expect(document.querySelector('.pro-passo')!.textContent).toContain('Mudas'));
    expect(document.querySelector('.pro-passo')!.textContent).toContain('40 unidades');
    fireEvent.click(document.querySelector('.pro-passo')!);
    expect(onde()).toBe('/deliveries?detail=e1');
    t.unmount(); abrir('/producers?produtor=p1');
    clicar('Novo pedido', await ficha().then(async (f) => { await within(f).findByRole('button', { name: 'Novo pedido' }); return f; }));
    expect(onde()).toBe('/services?novo&produtor=p1');
  });
  it('editar grava só o que mudou e mantém o CAF; se o banco recusar, nada se perde da tela', async () => {
    abrir('/producers?produtor=p1');
    const f = await ficha(); fireEvent.click(await within(f).findByRole('button', { name: 'Editar' }));
    const j = await screen.findByRole('dialog', { name: 'Editar Produtor' });
    expect((within(j).getByPlaceholderText('Número do CAF') as HTMLInputElement).value).toBe('MT77');
    fireEvent.click(within(j).getByLabelText('PNAE')); fireEvent.click(within(j).getByLabelText('Outro'));
    fireEvent.change(within(j).getByLabelText('Qual outro lugar?'), { target: { value: 'Laticínio' } });
    b.recusa = true; clicar('Salvar', j);
    await waitFor(() => expect(b.avisos.length).toBe(1));
    expect((within(j).getByLabelText('Qual outro lugar?') as HTMLInputElement).value).toBe('Laticínio');
    b.recusa = false; clicar('Salvar', j);
    await waitFor(() => expect(b.fez).toEqual([['mudar', { distribui: ['pnae', 'outro'], distribui_outro: 'Laticínio' }, { id: 'p1' }]]));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar Produtor' })).toBeNull());
    expect(await within(await ficha()).findByText('Laticínio')).toBeTruthy();
  });
  it('CPF errado que já estava no cadastro avisa na ficha, mas não trava a edição', async () => {
    Object.assign(b.gente[1], { cpf: '000.000.001-00', phone: null });
    abrir('/producers?produtor=p2');
    const f = await ficha('BENTO REIS');
    expect(await within(f).findByText('CPF não confere')).toBeTruthy();
    clicar('Editar', f);
    const j = await screen.findByRole('dialog', { name: 'Editar Produtor' });
    fireEvent.change(within(j).getByPlaceholderText('Número do CAF'), { target: { value: 'MT88' } });
    clicar('Salvar', j);
    await waitFor(() => expect(b.fez).toEqual([['mudar', { caf: 'MT88' }, { id: 'p2' }]]));
  });
  it('cadastra a partir da busca sem resultado e abre a ficha', async () => {
    abrir();
    fireEvent.change(await screen.findByLabelText('Quem você procura?'), { target: { value: 'elisa prado' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Cadastrar elisa prado' }));
    const j = await screen.findByRole('dialog', { name: 'Novo Produtor' });
    expect((within(j).getByPlaceholderText('NOME DO PRODUTOR') as HTMLInputElement).value).toBe('ELISA PRADO');
    fireEvent.change(within(j).getByPlaceholderText('-12.345678'), { target: { value: '-10,5' } });
    clicar('Cadastrar', j);
    expect(await within(j).findByText('Preencha os dois ou deixe os dois vazios')).toBeTruthy();
    expect(b.fez).toEqual([]);
  });
  it('sem histórico pode excluir; o Coordenador não vê excluir nem juntar', async () => {
    const t = abrir('/producers?produtor=p3');
    fireEvent.click(await within(await ficha('CÉLIA SÁ')).findByRole('button', { name: 'Excluir' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(b.fez).toEqual([['excluir', { id: ['p3'] }]]));
    await waitFor(() => expect(onde()).toBe('/producers'));
    t.unmount(); b.pleno = false; abrir('/producers?produtor=p4');
    const f = await ficha('DAVI MELO'); await within(f).findByRole('button', { name: 'Editar' });
    expect(within(f).queryByRole('button', { name: 'Excluir' })).toBeNull();
    expect(within(f).queryByRole('button', { name: 'Juntar cadastros' })).toBeNull();
  });
  it('juntar cadastros abre a ficha do que ficou', async () => {
    abrir('/producers?produtor=p1');
    fireEvent.click(await within(await ficha()).findByRole('button', { name: 'Juntar cadastros' }));
    fireEvent.click(await screen.findByText('juntar ANA LIMA'));
    expect(await ficha('BENTO REIS')).toBeTruthy();
  });
  it('excluir vários só oferece quem não tem histórico', async () => {
    abrir(); await screen.findByText('Cadastrados por último');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mais opções' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Excluir vários' }));
    const j = await screen.findByRole('dialog', { name: 'Excluir vários' });
    fireEvent.click(await within(j).findByLabelText('Marcar todos (1)'));
    expect(within(j).queryByText('DAVI MELO')).toBeNull();
    clicar('Excluir 1 cadastro', j);
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(b.fez).toEqual([['excluir', { id: ['p3'] }]]));
  });
  it('sem conexão, avisa e deixa tentar de novo', async () => {
    b.caiu = true; abrir();
    expect((await screen.findByRole('alert')).textContent).toContain('Nada foi apagado');
    b.caiu = false; clicar('Tentar de novo');
    expect(await screen.findByText('Cadastrados por último')).toBeTruthy();
  });
  it('a tela antiga continua disponível', async () => {
    localStorage.setItem('siscampo:produtores', 'antigo'); abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Usar Produtores novo' }, { timeout: 12000 }));
    expect(await screen.findByLabelText('Quem você procura?')).toBeTruthy();
  }, 15000);
});
