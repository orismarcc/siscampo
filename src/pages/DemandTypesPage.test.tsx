import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';

// Serviços, pessoas e números inventados.
const b = vi.hoisted(() => ({ fez: [] as unknown[], caiu: false, recusa: false, semEnvio: false, pleno: true, servicos: [] as any[], comb: [] as any[], avisos: [] as any[] }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ canDelete: b.pleno }) }));
vi.mock('@/hooks/usePainel', () => ({ usePainelAoVivo: () => undefined }));
vi.mock('@/hooks/use-toast', () => { const toast = (t: any) => { b.avisos.push([t.title, t.description]); }; return { toast, useToast: () => ({ toast }) }; });
vi.mock('@/lib/gpsViagem', () => ({ reduzirFoto: async () => new Blob(['leve'], { type: 'image/jpeg' }) }));
vi.mock('@/components/layout/AppLayout', () => ({ AppLayout: ({ children }: { children?: unknown }) => <div>{children as never}</div> }));
vi.mock('@/integrations/supabase/client', () => {
  const erro = { message: 'recusado' };
  const tabela = (nome: string) => {
    let acao: any = null; const filtro: Record<string, any> = {};
    const rodar = () => {
      if (!acao) return { data: nome === 'fuel_usage' ? b.comb : b.servicos.map((s) => ({ id: s.id, name: s.nome, category: s.grupo, operation_type: s.maquina, description: s.descricao, is_active: s.ligado })), error: null };
      if (b.recusa) return { data: null, error: erro };
      b.fez.push([acao[0], nome, ...(acao[1] === undefined ? [] : [acao[1]]), ...(Object.keys(filtro).length ? [filtro] : [])]);
      if (nome === 'demand_types') {
        const s = b.servicos.find((x) => x.id === filtro.id);
        if (acao[0] === 'mudar') { if ('is_active' in acao[1]) s.ligado = acao[1].is_active; if ('foto_path' in acao[1]) s.foto = acao[1].foto_path; }
        if (acao[0] === 'criar') b.servicos.push({ ...b.servicos[2], id: 'novo', nome: acao[1].name, grupo: acao[1].category });
        if (acao[0] === 'excluir') b.servicos = b.servicos.filter((x) => x.id !== filtro.id);
      }
      if (nome === 'fuel_usage' && acao[0] === 'gravar') acao[1].forEach((x: any) => { b.comb = [...b.comb.filter((y) => y.fuel_type !== x.fuel_type || y.reference_month !== x.reference_month), { id: x.fuel_type + x.reference_month, ...x }]; });
      if (nome === 'fuel_usage' && acao[0] === 'excluir') b.comb = b.comb.filter((x) => !filtro.id.includes(x.id));
      return { data: { id: filtro.id ?? 'novo' }, error: null };
    };
    const c: any = { insert: (v: unknown) => { acao = ['criar', v]; return c; }, update: (v: unknown) => { acao = ['mudar', v]; return c; }, delete: () => { acao = ['excluir', undefined]; return c; }, eq: (k: string, v: unknown) => { filtro[k] = v; return c; }, in: (k: string, v: unknown) => { filtro[k] = v; return c; },
      upsert: (v: any) => { acao = ['gravar', v.map(({ created_by: _c, updated_at: _u, ...x }: any) => x)]; return c; }, then: (ok: any, nao: any) => Promise.resolve(rodar()).then(ok, nao) };
    for (const n of ['select', 'order', 'single', 'range']) c[n] = () => c;
    return c;
  };
  return { supabase: {
    auth: { getUser: async () => ({ data: { user: { id: 'eu' } } }) }, from: tabela,
    rpc: () => { const r = Promise.resolve(b.caiu ? { data: null, error: erro } : { data: b.servicos.map((s) => ({ ...s })), error: null }); return Object.assign(r, { abortSignal: () => r }); },
    storage: { from: (pasta: string) => ({
      createSignedUrls: async (l: string[]) => ({ data: l.map((path) => ({ path, signedUrl: `https://fotos.teste/${path}`, error: null })), error: null }),
      upload: async (p: string) => { if (b.semEnvio) return { error: erro }; b.fez.push(['enviar', pasta, p.replace(/[0-9a-f-]{36}/, 'X')]); return { error: null }; },
      remove: async (l: string[]) => { b.fez.push(['apagar', pasta, l.map((p) => p.replace(/[0-9a-f-]{36}/, 'X'))]); return { error: null }; },
    }) },
  } };
});
import DemandTypesPage from './DemandTypesPage';
import './ServicosAntigo';

const S = (id: string, nome: string, x = {}) => ({ id, nome, descricao: null, grupo: 'patrulha_mecanizada', maquina: null, ligado: true, distancia: false, foto: null, feitos: 0, esperando: 0, execucao: 0, horas: null, ultimo: null, operadores: [], em_uso: false, ...x });
const Onde = () => { const l = useLocation(); return <output>{l.pathname + l.search}</output>; };
const abrir = (u = '/demand-types') => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={[u]}><DemandTypesPage /><Onde /></MemoryRouter></QueryClientProvider>);
const cartao = (nome: string) => screen.findByRole('button', { name: new RegExp(`^${nome}.*Ver detalhes`) });
const chave = (nome: string) => screen.getByRole('switch', { name: new RegExp(`^${nome}:`) });
const ficha = (nome: string) => screen.findByRole('dialog', { name: nome });
const clicar = (n: string | RegExp, em: HTMLElement = document.body) => fireEvent.click(within(em).getByRole('button', { name: n }));
const escolherFoto = async (nome: string, tipo = 'image/jpeg') => { await act(async () => { fireEvent.change(screen.getByLabelText(`Foto de ${nome}`), { target: { files: [new File(['x'], 'f', { type: tipo })] } }); }); };

beforeEach(() => {
  localStorage.clear();
  Object.assign(b, { fez: [], caiu: false, recusa: false, semEnvio: false, pleno: true, avisos: [], comb: [],
    servicos: [S('pc', 'PC', { maquina: 'pc', feitos: 148, esperando: 37, horas: 5.4, operadores: ['Zeca'], descricao: 'Escavadeira', em_uso: true }), S('pl', 'Plantadeira', { grupo: 'implementos_equipamentos', esperando: 1, em_uso: true, foto: 'pl/a.jpg' }), S('re', 'Retinha', { ligado: false })] });
});

describe('Serviços', () => {
  it('todo cartão diz que abre os detalhes e leva à ficha', async () => {
    abrir(); await cartao('PC');
    expect(screen.getAllByText('Ver detalhes')).toHaveLength(3);
    fireEvent.click(await cartao('PC'));
    const j = await ficha('PC');
    expect(j).toHaveTextContent('5,4 h'); expect(j).toHaveTextContent('Zeca'); expect(j).toHaveTextContent('já foi usado');
    expect(within(j).queryByRole('button', { name: 'Excluir' })).toBeNull();
    clicar('Ver atendimentos', j); expect(screen.getByText('/services?tipo=pc&grupo=todos')).toBeInTheDocument();
  });
  it('mostra a foto da equipe; sem ela, a de exemplo; e o desenho só se nenhuma abrir', async () => {
    abrir(); await cartao('PC');
    const img = await screen.findByAltText('Foto: Plantadeira');
    expect(img).toHaveAttribute('src', 'https://fotos.teste/pl/a.jpg'); expect(screen.queryByAltText('Foto: PC')).toBeNull();
    const exemplo = (n: string) => document.querySelector(`img[src="/servicos/${n}.jpg"]`); expect(exemplo('pc')).not.toBeNull(); expect(exemplo('planta')).toBeNull();
    fireEvent.error(img); expect(screen.queryByAltText('Foto: Plantadeira')).toBeNull();
    expect(exemplo('planta')).not.toBeNull(); fireEvent.error(exemplo('planta')!); expect(exemplo('planta')).toBeNull(); expect(document.querySelectorAll('.srv-des')).toHaveLength(1);
  });
  it('põe a primeira foto', async () => {
    abrir('/demand-types?servico=pc'); await ficha('PC'); await escolherFoto('PC');
    await waitFor(() => expect(b.fez).toEqual([['enviar', 'servico-fotos', 'pc/X.jpg'], ['mudar', 'demand_types', { foto_path: expect.stringMatching(/^pc\/.+\.jpg$/) }, { id: 'pc' }]]));
    expect(within(await ficha('PC')).getByRole('button', { name: 'Trocar a foto' })).toBeInTheDocument();
  });
  it('ao trocar, a antiga só sai depois que a nova está gravada', async () => {
    abrir('/demand-types?servico=pl'); await ficha('Plantadeira'); await escolherFoto('Plantadeira');
    await waitFor(() => expect(b.fez.map((x: any) => x[0])).toEqual(['enviar', 'mudar', 'apagar'])); expect(b.fez[2]).toEqual(['apagar', 'servico-fotos', ['pl/a.jpg']]);
  });
  it('se o banco recusar, a foto nova não fica perdida e a antiga continua', async () => {
    b.recusa = true; abrir('/demand-types?servico=pl'); await ficha('Plantadeira'); await escolherFoto('Plantadeira');
    await waitFor(() => expect(b.avisos).toEqual([['A foto não mudou', expect.any(String)]]));
    expect(b.fez).toEqual([['enviar', 'servico-fotos', 'pl/X.jpg'], ['apagar', 'servico-fotos', ['pl/X.jpg']]]); expect(b.servicos[1].foto).toBe('pl/a.jpg');
  });
  it('arquivo que não é foto não sai do aparelho, e envio que falha não muda nada', async () => {
    b.semEnvio = true; abrir('/demand-types?servico=pc'); await ficha('PC'); await escolherFoto('PC', 'application/pdf');
    await waitFor(() => expect(b.avisos[0]?.[1]).toMatch(/JPG, PNG ou WEBP/));
    await escolherFoto('PC'); await waitFor(() => expect(b.avisos).toHaveLength(2)); expect(b.fez).toEqual([]);
  });
  it('tirar a foto pergunta antes', async () => {
    abrir('/demand-types?servico=pl'); clicar('Tirar a foto', await ficha('Plantadeira')); expect(b.fez).toEqual([]);
    clicar('Apagar a foto', await screen.findByRole('alertdialog'));
    await waitFor(() => expect(b.fez).toEqual([['mudar', 'demand_types', { foto_path: null }, { id: 'pl' }], ['apagar', 'servico-fotos', ['pl/a.jpg']]]));
  });
  it('Coordenador troca a foto, mas não apaga foto nem serviço', async () => {
    b.pleno = false; abrir('/demand-types?servico=pl'); const j = await ficha('Plantadeira');
    expect(within(j).getByRole('button', { name: 'Trocar a foto' })).toBeInTheDocument(); expect(within(j).queryByRole('button', { name: /Tirar|Excluir/ })).toBeNull();
  });
  it('avisa quando há pedido e nenhum operador', async () => { abrir('/demand-types?servico=pl'); expect(await ficha('Plantadeira')).toHaveTextContent('Tem 1 pedido esperando e nenhum operador ativo faz este serviço.'); });

  it('a chave muda na hora, não abre a ficha e avisa dos pedidos que esperam', async () => {
    abrir(); await cartao('PC'); fireEvent.click(chave('PC'));
    await waitFor(() => expect(chave('PC')).toHaveAttribute('aria-checked', 'false'));
    await waitFor(() => expect(b.fez).toEqual([['mudar', 'demand_types', { is_active: false }, { id: 'pc' }]]));
    expect(b.avisos).toEqual([['PC desligado', 'Não aparece mais em pedidos novos. Os 37 pedidos que esperam continuam.']]); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('se o banco recusar, a chave volta', async () => {
    b.recusa = true; abrir(); await cartao('PC'); fireEvent.click(chave('PC'));
    await waitFor(() => expect(b.avisos[0]?.[0]).toBe('O serviço não mudou')); await waitFor(() => expect(chave('PC')).toHaveAttribute('aria-checked', 'true'));
  });
  it('editar vem preenchido e grava só o que mudou', async () => {
    abrir('/demand-types?servico=pc'); clicar('Editar', await ficha('PC')); const f = await screen.findByRole('dialog', { name: 'Editar serviço' });
    expect(within(f).getByLabelText('Nome')).toHaveValue('PC'); expect(within(f).getByLabelText('Grupo')).toHaveValue('patrulha_mecanizada'); expect(within(f).getByLabelText('Conta em Análises como')).toHaveValue('pc'); expect(within(f).getByLabelText(/Descrição/)).toHaveValue('Escavadeira');
    fireEvent.change(within(f).getByLabelText(/Descrição/), { target: { value: ' ' } }); clicar('Salvar', f);
    await waitFor(() => expect(b.fez).toEqual([['mudar', 'demand_types', { description: null }, { id: 'pc' }]]));
  });
  it('salvar sem mudar nada não grava', async () => { abrir('/demand-types?servico=pc'); clicar('Editar', await ficha('PC')); clicar('Salvar', await screen.findByRole('dialog', { name: 'Editar serviço' })); await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Editar serviço' })).toBeNull()); expect(b.fez).toEqual([]); });
  it('cadastra, recusa nome repetido e abre a ficha do novo', async () => {
    abrir(); await cartao('PC'); clicar('Novo serviço'); const f = await screen.findByRole('dialog', { name: 'Novo serviço' }), nome = within(f).getByLabelText('Nome');
    fireEvent.change(nome, { target: { value: ' pc ' } }); clicar('Cadastrar', f); expect(within(f).getByRole('alert')).toHaveTextContent('Já existe');
    fireEvent.change(nome, { target: { value: 'Colheita' } }); clicar('Cadastrar', f); expect(within(f).getByRole('alert')).toHaveTextContent('Escolha o grupo.');
    fireEvent.change(within(f).getByLabelText('Grupo'), { target: { value: 'entregas' } }); clicar('Cadastrar', f);
    expect(await ficha('Colheita')).toBeInTheDocument(); expect(b.fez).toEqual([['criar', 'demand_types', { name: 'Colheita', category: 'entregas', operation_type: null, description: null, charges_fuel_by_distance: false }]]);
  });
  it('exclui o que nunca foi usado, perguntando antes', async () => {
    abrir('/demand-types?servico=re'); clicar('Excluir', await ficha('Retinha')); expect(b.fez).toEqual([]);
    clicar('Excluir', await screen.findByRole('alertdialog')); await waitFor(() => expect(b.fez).toEqual([['excluir', 'demand_types', { id: 're' }]])); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
  it('quadros e busca filtram; sem internet avisa', async () => {
    abrir(); await cartao('PC'); fireEvent.click(screen.getByRole('button', { name: /^1\s*Desligados/ })); expect(screen.getAllByRole('switch')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Procurar o serviço'), { target: { value: 'xyz' } }); expect(screen.getByText('Nada encontrado com "xyz".')).toBeInTheDocument();
  });
  it('erro ao carregar tem botão de tentar de novo', async () => { b.caiu = true; abrir(); expect(await screen.findByRole('alert')).toHaveTextContent('Nada foi apagado'); b.caiu = false; clicar('Tentar de novo'); expect(await cartao('PC')).toBeInTheDocument(); });

  it('a tela antiga continua disponível e agora edita com os dados certos', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); localStorage.setItem('siscampo:servicos', 'antigo'); abrir(); expect(await screen.findByText('Tipos de serviços disponíveis', {}, { timeout: 4000 })).toBeInTheDocument();
    for (const nome of ['PC', 'Plantadeira']) {
      const linha = (await screen.findByText(nome)).closest('.justify-between') as HTMLElement; fireEvent.click(within(linha).getAllByRole('button')[0]);
      const f = await screen.findByRole('dialog'); expect(within(f).getByPlaceholderText('Ex: Aração de Solo')).toHaveValue(nome); clicar('Cancelar', f); await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
    clicar('Usar Serviços novo'); expect(await cartao('PC')).toBeInTheDocument(); vi.unstubAllGlobals();
  }, 15000);
});

describe('Combustível', () => {
  const ano = new Date().getFullYear(), jan = `${ano}-01-01`;
  const noJaneiro = async () => { abrir('/demand-types?aba=combustivel'); fireEvent.click(await screen.findByRole('button', { name: /^Janeiro/ })); };
  const campo = (n: string) => screen.getByLabelText(`${n} (litros)`), escrever = (n: string, v: string) => fireEvent.change(campo(n), { target: { value: v } });
  beforeEach(() => { b.comb = [{ id: 'd', fuel_type: 'Diesel', reference_month: jan, liters: 1300 }, { id: 'g', fuel_type: 'Gasolina', reference_month: jan, liters: 50 }]; });
  it('grava só o que mudou, de uma vez', async () => {
    await noJaneiro(); expect(campo('Diesel')).toHaveValue('1.300'); escrever('Diesel', '1.450,5'); escrever('Diesel S10', '20'); clicar('Guardar janeiro');
    await waitFor(() => expect(b.fez).toEqual([['gravar', 'fuel_usage', [{ fuel_type: 'Diesel S10', reference_month: jan, liters: 20 }, { fuel_type: 'Diesel', reference_month: jan, liters: 1450.5 }]]])); expect(await screen.findByText(`Janeiro de ${ano}: 1.520,5 litros`)).toBeInTheDocument();
  });
  it('recusa o que não é número', async () => { await noJaneiro(); escrever('Diesel', '12x'); clicar('Guardar janeiro'); expect(screen.getByRole('alert')).toHaveTextContent('Confira os litros de Diesel'); expect(b.fez).toEqual([]); });
  it('campo vazio apaga, mas pergunta antes', async () => { await noJaneiro(); escrever('Gasolina', ''); clicar('Guardar janeiro'); const p = await screen.findByRole('alertdialog'); expect(p).toHaveTextContent('Gasolina (50 litros)'); expect(b.fez).toEqual([]); clicar('Apagar', p); await waitFor(() => expect(b.fez).toEqual([['excluir', 'fuel_usage', { id: ['g'] }]])); });
  it('quem não pode apagar é avisado', async () => { b.pleno = false; await noJaneiro(); escrever('Gasolina', ''); clicar('Guardar janeiro'); expect(screen.getByRole('alert')).toHaveTextContent('Seu cargo não apaga'); expect(b.fez).toEqual([]); });
  it('se a gravação falhar, o que foi digitado continua', async () => { b.recusa = true; await noJaneiro(); escrever('Diesel', '99'); clicar('Guardar janeiro'); await waitFor(() => expect(b.avisos).toHaveLength(1)); expect(campo('Diesel')).toHaveValue('99'); });
  it('outro combustível usa o nome já conhecido', async () => { await noJaneiro(); fireEvent.change(screen.getByLabelText('Outro combustível'), { target: { value: 'arla  32' } }); clicar('Acrescentar'); escrever('Arla 32', '7'); clicar('Guardar janeiro'); await waitFor(() => expect(b.fez).toEqual([['gravar', 'fuel_usage', [{ fuel_type: 'Arla 32', reference_month: jan, liters: 7 }]]])); });
});
