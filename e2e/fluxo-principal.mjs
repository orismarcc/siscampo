// Teste de ponta a ponta (robô de navegador) — roda SÓ no CI, contra o
// Supabase TEMPORÁRIO com dados fictícios (e2e/dados-ficticios.sql).
//
// Fluxo: admin entra e vê Atendimentos e Produtores; operador entra, inicia e
// finaliza o atendimento (GPS simulado). A conferência no banco é feita pelo
// próprio workflow depois deste script.
import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:4173';
const SENHA = process.env.E2E_SENHA;
const PRODUTOR = 'Produtor Ficticio E2E';
const GPS = { latitude: -10.61, longitude: -51.61 };
// Imagem mínima válida (1x1 PNG) para as fotos da logística.
const FOTO = { name: 'foto.png', mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };

let falhas = 0;
const ok = (c, msg) => { console.log(`${c ? '✓' : '✗'} ${msg}`); if (!c) falhas++; };

async function entrar(page, email) {
  await page.goto(`${BASE}/login`);
  await page.getByPlaceholder('seu@email.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
}

// Cartão (card) do atendimento de um produtor na tela do operador.
const cartao = (page, nome) => page.locator('.rounded-lg, [class*="card"]').filter({ hasText: nome })
  .filter({ has: page.getByRole('button') }).last();

const browser = await chromium.launch();
try {
  // ─── Administrador ───────────────────────────────────────────────────────
  const adm = await browser.newContext();
  const pa = await adm.newPage();
  pa.on('pageerror', (e) => console.log('  [erro na página admin]', e.message));
  await entrar(pa, 'admin.e2e@teste.local');
  ok(true, 'admin entrou no sistema');

  // Painel: números do banco, quem espera por último e onde ninguém atende.
  const ve = (l) => l.first().waitFor({ timeout: 20000 }).then(() => true, () => false);
  await pa.goto(`${BASE}/dashboard`);
  ok(await ve(pa.getByRole('region', { name: 'Onde esperam a máquina' }).getByText('PA Fora E2E')), 'Painel: mostra onde esperam a máquina');
  ok(!(await pa.getByText(/ainda esperam? a máquina/).count()), 'Painel: sem o cartão de quem pagou e espera');
  ok(await ve(pa.getByRole('region', { name: 'No campo agora' }).getByText('Operador E2E')), 'Painel: mostra o operador no campo');
  await pa.getByRole('link', { name: /^Ninguém atende em PA Fora E2E/ }).click();
  ok(await ve(pa.getByRole('dialog').getByText('Ninguém ainda.')) && await ve(pa.getByRole('dialog').getByText('PA Fora E2E')), 'Painel: "Ninguém atende" abre o lugar certo para definir');
  await pa.goto(`${BASE}/dashboard`);
  await pa.getByRole('link', { name: 'Novo atendimento' }).click();
  ok(await ve(pa.getByRole('dialog').getByText('Novo Atendimento')), 'Painel: "Novo atendimento" abre o cadastro');
  await pa.goto(`${BASE}/dashboard`);
  await pa.getByRole('button', { name: 'Mais opções' }).click();
  await pa.getByRole('menuitem', { name: 'Usar o painel antigo' }).click();
  await pa.getByRole('button', { name: 'Usar o painel novo' }).click({ timeout: 20000 });
  ok(await ve(pa.getByRole('region', { name: 'Onde esperam a máquina' })), 'Painel: ida e volta ao painel antigo');
  // No celular, o campo vem antes de onde esperam.
  await pa.setViewportSize({ width: 390, height: 844 });
  const topoDe = async (nome) => (await pa.getByRole('region', { name: nome }).boundingBox().catch(() => null))?.y ?? NaN;
  ok(await topoDe('Atendimentos finalizados') < await topoDe('No campo agora') && await topoDe('No campo agora') < await topoDe('Onde esperam a máquina'), 'Painel no celular: gráfico, campo e depois onde esperam');
  await pa.setViewportSize({ width: 1280, height: 720 });

  await pa.goto(`${BASE}/services`);
  // Tela por espera: abre em quem já pagou e ainda não tem a máquina.
  await pa.getByRole('heading', { name: '1 atendimento pago espera a máquina' }).waitFor({ timeout: 30000 }).catch(() => {});
  ok(await pa.getByRole('heading', { name: '1 atendimento pago espera a máquina' }).first().isVisible().catch(() => false)
    && await pa.getByText('Produtora Espera E2E').first().isVisible().catch(() => false), 'Atendimentos: abre em quem pagou e espera');
  // Quantidade por serviço: a lista tem que bater com o número do cartão.
  const cartaoServico = pa.getByRole('region', { name: 'Abertos por serviço' }).getByRole('button', { name: /Gradagem E2E$/ });
  const quantos = parseInt(await cartaoServico.innerText({ timeout: 15000 }).catch(() => '0'), 10);
  await cartaoServico.click();
  await pa.getByRole('tab', { name: `Todos os abertos ${quantos}`, selected: true }).or(pa.getByRole('tab', { name: `Todos os abertos${quantos}`, selected: true })).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(quantos > 0 && (await pa.getByRole('tab', { name: /Todos os abertos/ }).innerText()).replace(/\D/g, '') === String(quantos), 'Atendimentos: a lista bate com o número do serviço');
  await cartaoServico.click();
  await pa.getByRole('tab', { name: /Pagaram e esperam/, selected: true }).waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByRole('tab', { name: /Pagaram e esperam/, selected: true }).isVisible().catch(() => false), 'Atendimentos: tocar de novo no serviço volta para onde estava');
  const buscaNova = pa.getByLabel('Buscar atendimento');
  await buscaNova.fill('FICTÍCIO');
  await pa.getByText(PRODUTOR).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(PRODUTOR).first().isVisible().catch(() => false), 'Atendimentos: a busca procura em todos os abertos');
  await buscaNova.fill('ninguem com este nome');
  await pa.getByText('Nada encontrado para').waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText('Nada encontrado para').first().isVisible().catch(() => false), 'Atendimentos: busca sem resultado avisa na tela nova');
  await buscaNova.fill('');
  await pa.getByText('Produtora Espera E2E').first().waitFor({ timeout: 15000 }).catch(() => {});
  // Filtro por operador.
  const filtrarOperador = async (nome) => {
    await pa.getByLabel('Operador', { exact: true }).click();
    await pa.getByRole('option', { name: nome, exact: true }).click();
  };
  await pa.getByRole('button', { name: 'Filtrar', exact: true }).click();
  await pa.getByRole('tab', { name: /Todos os abertos/ }).click();
  await filtrarOperador('Sem operador');
  await pa.getByText(PRODUTOR).first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  ok(await pa.getByText('Produtora Espera E2E').first().isVisible().catch(() => false) && !(await pa.getByText(PRODUTOR).first().isVisible().catch(() => false)), 'Atendimentos: filtro "Sem operador"');
  await pa.getByRole('button', { name: 'Tirar filtro Operador: Sem operador' }).click();
  await pa.getByText(PRODUTOR).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(PRODUTOR).first().isVisible().catch(() => false), 'Atendimentos: tirar o filtro volta a lista');
  // A lista antiga continua a um toque.
  await pa.getByRole('button', { name: 'Mais opções' }).click();
  await pa.getByRole('menuitem', { name: 'Usar a lista antiga' }).click();
  await pa.getByText(PRODUTOR).first().waitFor({ timeout: 30000 }).catch(() => {});
  ok(await pa.getByText(PRODUTOR).first().isVisible(), 'Atendimentos (lista antiga): mostra o atendimento fictício');
  // A busca, as contagens e a página vêm do banco.
  const buscaAt = pa.getByPlaceholder('Buscar por produtor...');
  await buscaAt.fill('FICTÍCIO');
  await pa.getByText('Produtor Fora E2E').first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(PRODUTOR).first().isVisible().catch(() => false)
    && !(await pa.getByText('Produtor Fora E2E').first().isVisible().catch(() => false)), 'Atendimentos: busca por nome ignora acento e maiúscula');
  await buscaAt.fill('111444777');
  await pa.getByText('Produtor Fora E2E').first().waitFor({ timeout: 15000 }).catch(() => {});
  await pa.getByText(PRODUTOR).first().waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  ok(await pa.getByText('Produtor Fora E2E').first().isVisible().catch(() => false)
    && !(await pa.getByText(PRODUTOR).first().isVisible().catch(() => false)), 'Atendimentos: busca por CPF');
  await buscaAt.fill('ninguem com este nome');
  await pa.getByText('Nenhum atendimento ativo').waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText('Nenhum atendimento ativo').isVisible().catch(() => false), 'Atendimentos: busca sem resultado avisa');
  await buscaAt.fill('');
  await pa.getByText(PRODUTOR).first().waitFor({ timeout: 15000 }).catch(() => {});
  await pa.getByRole('button', { name: 'Novo', exact: true }).first().click();
  const formAt = pa.getByRole('dialog');
  await formAt.getByText('Selecione o produtor').click({ timeout: 20000 });
  await pa.getByPlaceholder('Buscar produtor...').fill('fora e2e');
  ok(await pa.getByText('Produtor Fora E2E').last().isVisible().catch(() => false), 'Atendimentos: Novo abre com o cadastro de produtores');
  await pa.goto(`${BASE}/services`);
  await pa.getByRole('button', { name: 'Usar a tela nova' }).click();
  await pa.getByRole('tab', { name: /Pagaram e esperam/ }).waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByRole('tab', { name: /Pagaram e esperam/ }).isVisible().catch(() => false), 'Atendimentos: volta da lista antiga para a tela nova');
  await pa.goto(`${BASE}/services?detail=e2e00000-0000-0000-0000-000000000034`);
  await pa.getByRole('dialog').getByRole('button', { name: 'Editar', exact: true }).first().click({ timeout: 20000 });
  await pa.getByRole('combobox').filter({ hasText: '- CPF:' }).first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await pa.getByRole('combobox').filter({ hasText: '- CPF:' }).first().isVisible().catch(() => false), 'Atendimentos: Editar abre com o produtor e o CPF preenchidos');

  // Produtores: busca em destaque; o número vem do banco e o CPF nunca vai para o endereço.
  const ficha = () => pa.getByRole('dialog', { name: PRODUTOR });
  await pa.goto(`${BASE}/producers`);
  await pa.getByRole('button', { name: /Todos$/ }).click({ timeout: 30000 });
  ok(await ve(pa.getByRole('button', { name: `Ver ficha de ${PRODUTOR}` })), 'Produtores: lista mostra o produtor fictício');
  const buscaPr = pa.getByLabel('Quem você procura?');
  await buscaPr.fill('11144477735');
  ok(await ve(pa.getByRole('heading', { name: '1 produtor', exact: true })) && await ve(pa.getByRole('button', { name: 'Ver ficha de Produtor Fora E2E' })), 'Produtores: busca por CPF sem pontos acha um');
  ok(!/111\D*444\D*777/.test(decodeURIComponent(pa.url())), 'Produtores: o CPF buscado não aparece no endereço');
  await buscaPr.fill('FICTÍCIO E2E');
  await pa.getByRole('button', { name: `Ver ficha de ${PRODUTOR}` }).click({ timeout: 20000 });
  ok(await ve(ficha().getByRole('region', { name: 'Soma do que foi finalizado' }).getByText('Entrega Alevinos E2E')), 'Produtores: a ficha soma o que foi finalizado');
  await ficha().getByRole('button', { name: /^Gradagem E2E/ }).click({ timeout: 20000 });
  ok(await pa.waitForURL((u) => u.pathname === '/services' && u.searchParams.get('detail') === 'e2e00000-0000-0000-0000-000000000004', { timeout: 20000 }).then(() => true, () => false)
    && await ve(pa.getByRole('dialog')), 'Produtores: o atendimento do histórico abre com um toque');
  await pa.goBack();
  ok(await ve(ficha()), 'Produtores: voltar cai de novo na ficha');
  await ficha().getByRole('button', { name: 'Editar', exact: true }).click({ timeout: 20000 });
  ok(await ve(pa.getByLabel('Feiras')) && await pa.locator('input').filter({ visible: true }).evaluateAll((l) => l.some((i) => /ficticio e2e/i.test(i.value))).catch(() => false), 'Produtores: Editar abre com o cadastro preenchido');
  await pa.getByLabel('Feiras').click();
  await pa.getByRole('dialog').last().locator('button[type=submit]').click();
  ok(await ve(ficha().getByRole('listitem').filter({ hasText: /^Feiras$/ })), 'Produtores: guarda para onde ele distribui');
  await pa.goto(`${BASE}/producers?ver=mapa`);
  ok(await ve(pa.locator('.leaflet-container')), 'Produtores: o mapa abre com a lista completa');
  // A tela antiga continua disponível, com a seleção presa ao filtro.
  await pa.goto(`${BASE}/producers`);
  await pa.getByRole('button', { name: 'Mais opções' }).click({ timeout: 20000 });
  await pa.getByRole('menuitem', { name: 'Usar Produtores antigo' }).click();
  await pa.getByPlaceholder('Buscar...').fill('11144477735');
  await ve(pa.getByText(/^1 produtor\(es\)/));
  await pa.getByLabel('Selecionar todos').click();
  ok(await ve(pa.getByRole('button', { name: /Excluir 1 selecionado/ })), 'Produtores (tela antiga): selecionar todos marca só os do filtro');
  await pa.getByRole('button', { name: 'Usar Produtores novo' }).click();
  ok(await ve(pa.getByLabel('Quem você procura?')), 'Produtores: ida e volta à tela antiga');
  // Entregas: lote novo, entrega nova nele e o caminho até marcar como entregue.
  await pa.goto(`${BASE}/deliveries`);
  await pa.getByRole('button', { name: 'Novo lote' }).click({ timeout: 20000 });
  const lo = pa.getByRole('dialog');
  await lo.getByLabel('O que será entregue').selectOption({ label: 'Entrega Alevinos E2E' });
  await lo.getByLabel('Nome do lote').fill('Lote E2E');
  await lo.getByLabel('Quantidade').fill('100');
  await lo.getByRole('button', { name: 'Cadastrar lote' }).click();
  ok(await ve(pa.getByRole('heading', { name: 'Lote E2E' })), 'Entregas: lote cadastrado abre por dentro');
  await pa.getByRole('button', { name: 'Entregar deste lote' }).click();
  const en = pa.getByRole('dialog');
  await en.getByLabel('Quem vai receber').fill('fora e2e', { timeout: 20000 });
  await en.getByRole('button', { name: /Produtor Fora E2E/i }).click();
  await en.getByLabel('Quantidade').fill('101');
  await en.getByRole('button', { name: 'Cadastrar entrega' }).click();
  ok(await ve(pa.getByText(/Estoque insuficiente/).first()) && await en.isVisible(), 'Entregas: acima do estoque é recusado e o formulário continua aberto');
  await en.getByLabel('Quantidade').fill('30');
  await en.getByRole('button', { name: 'Cadastrar entrega' }).click();
  await pa.getByRole('button', { name: 'Marcar como entregue' }).click({ timeout: 20000 });
  await pa.getByRole('button', { name: 'Confirmar entrega' }).click();
  ok(await ve(pa.getByText('Entregue em')), 'Entregas: marcada como entregue');
  // Editar sem mexer em nada não pode tirar o lote.
  await pa.getByRole('button', { name: 'Editar', exact: true }).click();
  await ve(pa.getByRole('dialog').getByLabel('Quantidade'));
  await pa.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await pa.getByRole('dialog').waitFor({ state: 'hidden', timeout: 20000 });
  await pa.goto(`${BASE}/deliveries`);
  ok(await ve(pa.getByText('30 de 100 alevinos')), 'Entregas: depois de editar, o estoque do lote continua certo');
  // Análises → Mapa da demanda: marcar a posição do assentamento com um clique.
  await pa.goto(`${BASE}/analytics`);
  await pa.getByText('Mapa da demanda').first().click();
  await pa.getByText('PA Ficticio E2E — marcar').first().waitFor({ timeout: 30000 }).catch(() => {});
  const marcar = pa.getByText('PA Ficticio E2E — marcar').first();
  ok(await marcar.isVisible().catch(() => false), 'Mapa da demanda: assentamento sem posição aparece para marcar');
  await marcar.click().catch(() => {});
  await pa.waitForTimeout(700);
  const mapa = pa.locator('.leaflet-container').first();
  await pa.locator('.leaflet-limites-municipio-pane path').first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
  ok((await pa.locator('.leaflet-limites-municipio-pane path').count()) >= 1, 'Mapa da demanda: limite do município (IBGE) desenhado');
  await mapa.scrollIntoViewIfNeeded();
  const box = await mapa.boundingBox();
  if (box) await mapa.click({ position: { x: box.width / 2, y: box.height / 2 } });
  await pa.getByText('Posição do assentamento salva').first().waitFor({ timeout: 15000 }).catch(() => {});
  const avisos = await pa.locator('ol li').allInnerTexts().catch(() => []);
  console.log('  avisos após marcar:', JSON.stringify(avisos));
  ok(avisos.some((t) => t.includes('Posição do assentamento salva')), 'Mapa da demanda: clique no mapa salvou a posição');

  // ─── SEFAZ: Boleto GTA no balcão, repetido, desfazer e a folha do mês (PDF) ─
  await pa.goto(`${BASE}/sefaz`);
  await pa.getByLabel('Buscar pessoa').fill('e2e sefaz', { timeout: 30000 });
  await pa.getByRole('button', { name: 'Outro registro para PRODUTOR SEFAZ E2E' }).click();
  const dlgS = pa.getByRole('dialog');
  await dlgS.getByRole('button', { name: 'Boleto GTA' }).click();
  await dlgS.getByRole('button', { name: 'Guardar' }).click();
  await dlgS.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  ok(await ve(pa.locator('.sef-lst').getByText('Boleto GTA').first()), 'SEFAZ: Boleto GTA entra na lista do dia');
  await pa.getByLabel('Buscar pessoa').fill('produtor sefaz');
  await pa.getByRole('button', { name: 'Registrar Nota Fiscal para PRODUTOR SEFAZ E2E' }).click();
  ok(await ve(pa.locator('.sef-lst').getByText('Nota Fiscal').first()), 'SEFAZ: um toque registra a Nota Fiscal');
  await pa.getByLabel('Buscar pessoa').fill('produtor sefaz e2e');
  await pa.getByRole('button', { name: 'Registrar Nota Fiscal para PRODUTOR SEFAZ E2E' }).click();
  ok(await ve(dlgS.getByText(/Já tem 1 registro de Nota Fiscal hoje/)), 'SEFAZ: repetido no mesmo dia avisa antes');
  await dlgS.getByRole('button', { name: 'Voltar' }).click();
  await dlgS.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await pa.getByRole('button', { name: 'Desfazer', exact: true }).click();
  await pa.locator('.sef-lst').getByText('Nota Fiscal').first().waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  ok((await pa.locator('.sef-lst').getByText('Nota Fiscal').count()) === 0, 'SEFAZ: desfazer tira o registro');
  const mesAtual = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Cuiaba' });
  await pa.getByRole('button', { name: new RegExp(`^${mesAtual}: `, 'i') }).click();
  await pa.getByTestId('folha').setInputFiles({ name: 'folha-assinada.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 teste e2e %%EOF') });
  ok(await ve(pa.getByText('folha-assinada.pdf').first()), 'SEFAZ: folha assinada anexada ao mês');
  await pa.getByRole('button', { name: 'Mais opções' }).click();
  await pa.getByRole('menuitem', { name: 'Usar a tela antiga' }).click();
  await pa.getByRole('button', { name: 'Usar a tela nova' }).click({ timeout: 20000 });
  ok(await ve(pa.getByText('Atendimentos do mês')), 'SEFAZ: ida e volta à tela antiga');

  // ─── Entregas: anexar o termo de entrega que estava faltando ─────────────
  await pa.goto(`${BASE}/deliveries`);
  await pa.getByRole('button', { name: 'Métricas' }).click({ timeout: 20000 });
  ok(await ve(pa.getByText('A quem as entregas já chegaram')), 'Entregas: as métricas aparecem');
  await pa.getByRole('button', { name: 'Lista', exact: true }).click();
  ok(await ve(pa.getByText(/^2 entregas para/)), 'Entregas: a lista traz as duas');
  await pa.getByRole('button', { name: /10 alevinos/ }).click();
  await pa.getByRole('button', { name: 'Anexar o termo assinado' }).click({ timeout: 20000 });
  const dlgT = pa.getByRole('dialog').filter({ hasText: 'Termo de entrega' });
  await dlgT.waitFor({ timeout: 15000 });
  await dlgT.locator('input[type=file]').setInputFiles({ name: 'termo-e2e.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 termo e2e %%EOF') });
  await dlgT.getByText('termo-e2e.pdf').first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await dlgT.getByText('termo-e2e.pdf').first().isVisible().catch(() => false), 'Entregas: termo (PDF) anexado à entrega do produtor');
  // fecha a janela do termo (enquanto aberta, a página ao fundo fica inacessível)
  for (let i = 0; i < 3 && (await pa.getByRole('dialog').count()) > 0; i++) {
    await pa.keyboard.press('Escape');
    await pa.waitForTimeout(600);
  }
  console.log('  janelas abertas após fechar o termo:', await pa.getByRole('dialog').count());
  const cardTermo = await ve(pa.getByText('1 arquivo anexado').first());
  if (!cardTermo) console.log('  textos com "termo":', JSON.stringify((await pa.locator('body').innerText()).split('\n').filter((l) => /termo/i.test(l))));
  ok(cardTermo, 'Entregas: a entrega mostra o termo anexado');
  await pa.goto(`${BASE}/deliveries`);
  await pa.getByRole('button', { name: 'Mais opções' }).click({ timeout: 20000 });
  await pa.getByRole('menuitem', { name: 'Usar Entregas antiga' }).click();
  await pa.getByRole('button', { name: 'Usar Entregas nova' }).click({ timeout: 20000 });
  ok(await ve(pa.getByText('Falta entregar').first()), 'Entregas: ida e volta à tela antiga');

  // ─── Atendimentos por operador: passar para alguém, desfazer e a tela antiga ───
  await pa.goto(`${BASE}/field-services`);
  ok(await ve(pa.getByText('Prontos, mas sem quem atenda')), 'Por operador: avisa quem está pronto e sem operador');
  await pa.getByRole('button', { name: 'Escolher operador' }).first().click();
  await pa.getByRole('checkbox', { name: /Produtora Espera E2E/ }).click();
  await pa.getByRole('button', { name: 'Escolher quem vai (1 marcado)' }).click();
  await pa.getByRole('radio', { name: /Operador E2E/ }).click();
  await pa.getByRole('button', { name: 'Passar 1 para Operador E2E' }).click();
  ok(await ve(pa.getByRole('heading', { name: 'Fila de Operador E2E' })) && await ve(pa.getByRole('listitem').filter({ hasText: 'Produtora Espera E2E' }).first()), 'Por operador: passou para a fila');
  await pa.getByRole('button', { name: 'Desfazer' }).click();
  ok(await ve(pa.getByText('Desfeito. Tudo voltou como estava.').first()) && await ve(pa.getByText('Prontos, mas sem quem atenda')), 'Por operador: desfazer devolve');
  await pa.getByRole('button', { name: 'Mais opções' }).click();
  await pa.getByRole('menuitem', { name: 'Usar a tela antiga' }).click();
  await pa.getByRole('button', { name: 'Usar a tela nova' }).click({ timeout: 20000 });
  ok(await ve(pa.getByText('Prontos, mas sem quem atenda')), 'Por operador: ida e volta à tela antiga');

  // ─── Patrimônio: cadastrar, dizer onde está, desfazer e a tela antiga ─────
  await pa.goto(`${BASE}/patrimony`);
  await pa.getByRole('button', { name: /^Novo bem$|^Cadastrar o primeiro$/ }).first().click();
  const dlgB = pa.getByRole('dialog');
  await dlgB.locator('#pat-name').fill('Bem de Teste E2E');
  await dlgB.locator('#pat-number-mun').fill('E2E-0001');
  await dlgB.locator('#pat-value').fill('206.400,00');
  await dlgB.locator('button[type="submit"]').click();
  ok(await ve(dlgB.getByText('Nº municipal E2E-0001')) && await ve(dlgB.getByText(/206\.400,00/).first()), 'Patrimônio: cadastra com o valor certo');
  await dlgB.getByRole('button', { name: 'Dizer onde está' }).click();
  await dlgB.getByLabel('Onde está?').fill('Pátio E2E');
  await dlgB.getByRole('button', { name: 'Guardar' }).click();
  ok(await ve(dlgB.getByRole('button', { name: 'Mudar de lugar' })) && await ve(dlgB.getByRole('listitem').filter({ hasText: 'Pátio E2E' })), 'Patrimônio: mudança entra na ficha e no histórico');
  await pa.getByRole('button', { name: 'Desfazer', exact: true }).click();
  ok(await ve(dlgB.getByRole('button', { name: 'Dizer onde está' })), 'Patrimônio: desfazer devolve');
  await dlgB.getByRole('button', { name: 'Fechar' }).click();
  await pa.getByRole('button', { name: 'Mais opções' }).click();
  await pa.getByRole('menuitem', { name: 'Usar a tela antiga' }).click();
  await pa.getByRole('button', { name: 'Usar a tela nova' }).click({ timeout: 20000 });
  ok(await ve(pa.getByText('Bem de Teste E2E').first()), 'Patrimônio: ida e volta à tela antiga');

  // ─── Frotas: cadastro de veículo com dados técnicos ──────────────────────
  await pa.goto(`${BASE}/frota`);
  await pa.getByRole('tab', { name: /^Veículos \d/ }).click();
  await pa.getByRole('button', { name: /Novo Veículo/ }).click();
  const dlgV = pa.getByRole('dialog').filter({ hasText: 'Novo Veículo' });
  await dlgV.waitFor({ timeout: 15000 });
  await dlgV.locator('#name').fill('Caminhonete E2E');
  await dlgV.locator('#patrimony').fill('PAT-E2E-1');
  await dlgV.locator('#placa').fill('e2e1a23');
  await dlgV.locator('#marca').fill('Marca E2E');
  await dlgV.locator('#modelo').fill('Modelo E2E');
  await dlgV.locator('#ano-fab').fill('2020');
  await dlgV.locator('#ano-mod').fill('2021');
  await dlgV.locator('#hodometro').fill('15.000');
  await dlgV.getByRole('button', { name: 'Cadastrar' }).click();
  await pa.getByText(/E2E1A23/).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(/E2E1A23 · Marca E2E Modelo E2E · 2021/).first().isVisible().catch(() => false),
    'Frotas: veículo cadastrado com placa, marca, modelo e ano');

  // ─── Frota etapa 2: situação automática + leitura atual + Manutenções ────
  const cardCam = () => pa.getByRole('button', { name: /Abrir ficha de Caminhonete E2E/ });
  ok(/Disponível/.test(await cardCam().innerText().catch(() => '')) && /15\.000 km/.test(await cardCam().innerText().catch(() => '')),
    'Frota: cartão mostra "Disponível" e o hodômetro do cadastro (15.000 km)');
  await pa.goto(`${BASE}/frota?aba=manutencoes`);
  await pa.getByRole('tab', { name: /Em aberto/ }).waitFor({ timeout: 15000 });
  await pa.getByText(/Nenhuma manutenção/).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(/Nenhuma manutenção/).first().isVisible().catch(() => false), 'Manutenções: aba "Em aberto" vazia no início');
  await pa.getByRole('button', { name: /Nova manutenção/ }).click();
  const dlgM = pa.getByRole('dialog').filter({ hasText: 'Nova manutenção' });
  await dlgM.waitFor({ timeout: 15000 });
  await dlgM.getByRole('combobox').first().click();
  await pa.getByRole('option', { name: /Caminhonete E2E/ }).click();
  await dlgM.getByPlaceholder(/troca de correia/).fill('Troca de pneu E2E');
  await dlgM.getByPlaceholder('Opcional').fill('14.000');
  ok(await dlgM.getByText(/Menor que a última leitura/).isVisible().catch(() => false), 'Manutenções: avisa leitura menor que a última');
  await dlgM.getByPlaceholder('Opcional').fill('15.200');
  await dlgM.getByRole('button', { name: 'Registrar' }).click();
  await pa.getByText('Entrou com 15.200 km').first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText('Entrou com 15.200 km').first().isVisible().catch(() => false), 'Manutenções: registrada e listada em aberto com o hodômetro');
  await pa.goto(`${BASE}/frota`);
  await pa.getByRole('tab', { name: /^Veículos \d/ }).click();
  await cardCam().waitFor({ timeout: 15000 }).catch(() => {});
  await pa.waitForTimeout(1500);
  const txtCam = await cardCam().innerText().catch(() => '');
  ok(/Em manutenção/.test(txtCam) && /15\.200 km/.test(txtCam), 'Frota: cartão passa a "Em manutenção" com a leitura nova (15.200 km)');
  await pa.goto(`${BASE}/frota?aba=manutencoes`);
  await pa.getByRole('button', { name: /^Finalizar$/ }).first().click();
  const dlgF = pa.getByRole('dialog').filter({ hasText: 'Finalizar manutenção' });
  await dlgF.waitFor({ timeout: 15000 });
  await dlgF.getByPlaceholder(/1\.250,00/).fill('350,00');
  await dlgF.getByRole('button', { name: 'Finalizar' }).click();
  await pa.getByText(/Nenhuma manutenção em aberto/).first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.getByText(/Nenhuma manutenção em aberto/).first().isVisible().catch(() => false), 'Manutenções: finalizada sai de "Em aberto"');
  await pa.getByRole('tab', { name: /Histórico/ }).click();
  ok(await pa.getByText('Troca de pneu E2E').first().isVisible().catch(() => false), 'Manutenções: aparece no Histórico');

  // ─── Frota etapa 3a: viagem agendada → saída → chegada (km) ─────────────
  const amanha = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10);
  const novaViagem = async (finalidade) => {
    await pa.getByRole('button', { name: /Nova viagem/ }).click();
    const d = pa.getByRole('dialog').filter({ hasText: 'Nova viagem' });
    await d.waitFor({ timeout: 15000 });
    await d.getByRole('combobox', { name: 'Veículo' }).click();
    await pa.getByRole('option', { name: /Caminhonete E2E/ }).click();
    await d.locator('#viagem-finalidade').fill(finalidade);
    await d.locator('#viagem-saida-data').fill(amanha);
    await d.locator('#viagem-retorno-data').fill(amanha);
    return d;
  };
  await pa.goto(`${BASE}/frota?aba=viagens`);
  const dV = await novaViagem('Reunião E2E');
  await dV.getByRole('button', { name: 'Agendar (aprovada)' }).click();
  await pa.locator('[data-testid="cartao-viagem"]').filter({ hasText: 'Reunião E2E' }).getByRole('button', { name: 'Registrar saída' }).waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pa.locator('[data-testid="cartao-viagem"]').filter({ hasText: 'Reunião E2E' }).getByRole('button', { name: 'Registrar saída' }).isVisible().catch(() => false), 'Viagens: agendada aparece na Agenda');
  const dC = await novaViagem('Conflito E2E');
  ok(await dC.getByText(/já tem viagem aprovada nesse horário/).isVisible().catch(() => false)
    && await dC.getByRole('button', { name: 'Agendar (aprovada)' }).isDisabled().catch(() => false),
    'Viagens: mesmo veículo no mesmo horário é bloqueado');
  await dC.getByRole('button', { name: 'Cancelar' }).click();
  // GPS simulado do aparelho do escritório (Confresa)
  await adm.grantPermissions(['geolocation']);
  await adm.setGeolocation({ latitude: -10.6436, longitude: -51.5689 });
  // Cartão da viagem do escritório (a Agenda também tem a viagem do motorista de teste).
  const cardViagem = () => pa.locator('[data-testid="cartao-viagem"]').filter({ hasText: 'Reunião E2E' });
  const ponto = async (botao, titulo, { gps = true, kmTxt = '' } = {}) => {
    await cardViagem().getByRole('button', { name: botao }).first().waitFor({ timeout: 15000 }).catch(() => {});
    await cardViagem().getByRole('button', { name: botao }).first().click();
    const d = pa.getByRole('dialog').filter({ hasText: titulo });
    await d.waitFor({ timeout: 15000 });
    if (gps) {
      await d.getByRole('button', { name: /Usar GPS/ }).click();
    } else {
      await d.getByRole('button', { name: /Marcar no mapa/ }).click();
      const m = pa.getByRole('dialog').filter({ hasText: 'Procurar no mapa' });
      await m.waitFor({ timeout: 15000 });
      await pa.waitForTimeout(800);
      await m.locator('.leaflet-container').click({ position: { x: 200, y: 150 } });
      await m.getByRole('button', { name: 'Usar este ponto' }).click();
    }
    await d.getByTestId('ponto-marcado').waitFor({ timeout: 15000 }).catch(() => {});
    if (kmTxt) await d.locator('#reg-km').fill(kmTxt);
    return d;
  };
  const dS = await ponto('Registrar saída', 'Registrar saída', { kmTxt: '15.300' });
  ok(/GPS/.test(await dS.getByTestId('ponto-marcado').innerText().catch(() => '')), 'Viagens: saída com ponto do GPS');
  await dS.getByRole('button', { name: 'Confirmar saída' }).click();
  const dP = await ponto('Parada', 'Registrar parada', { gps: false });
  ok(/marcado no mapa/.test(await dP.getByTestId('ponto-marcado').innerText().catch(() => '')), 'Viagens: parada com ponto marcado no mapa');
  await dP.locator('#reg-local').fill('Posto E2E');
  await dP.getByRole('button', { name: 'Confirmar parada' }).click();
  const dD = await ponto('Chegou ao destino', 'Registrar chegada ao destino');
  await dD.getByRole('button', { name: 'Confirmar chegada ao destino' }).click();
  const dCh = await ponto('Registrar retorno', 'Registrar retorno', { kmTxt: '15.250' });
  ok(await dCh.getByText(/não pode ser menor que o já registrado/).isVisible().catch(() => false), 'Viagens: km do retorno menor que o da saída é recusado');
  await dCh.locator('#reg-km').fill('15.450');
  await dCh.getByRole('button', { name: 'Confirmar retorno' }).click();
  await pa.getByText(/Retorno registrado/).first().waitFor({ timeout: 15000 }).catch(() => {});
  await pa.getByRole('tab', { name: /Histórico/ }).click();
  ok(await pa.getByText(/150 km rodados/).first().waitFor({ timeout: 15000 }).then(() => true, () => false), 'Viagens: concluída no Histórico com 150 km rodados');
  await pa.getByRole('button', { name: /Trajeto \(4\)/ }).first().click().catch(() => {});
  ok(await pa.getByRole('dialog').filter({ hasText: 'Trajeto' }).locator('.leaflet-container').isVisible().catch(() => false)
    && await pa.getByText('Parada · Posto E2E').isVisible().catch(() => false), 'Viagens: trajeto com 4 pontos no mapa');
  await pa.keyboard.press('Escape');
  await pa.goto(`${BASE}/frota`);
  await pa.getByRole('tab', { name: /^Veículos \d/ }).click();
  await cardCam().waitFor({ timeout: 15000 }).catch(() => {});
  await pa.waitForTimeout(1500);
  ok(/15\.450 km/.test(await cardCam().innerText().catch(() => '')), 'Frota: hodômetro sobe com o km da chegada da viagem (15.450 km)');
  await adm.close();

  // ─── Frota etapa 3b: condutor no celular (Minhas viagens), com e sem sinal ──
  const mot = await browser.newContext({ viewport: { width: 390, height: 820 },
    geolocation: { latitude: -10.6436, longitude: -51.5689, accuracy: 10 }, permissions: ['geolocation'] });
  const pm = await mot.newPage();
  await entrar(pm, 'motorista.e2e@teste.local');
  await pm.waitForURL(/minhas-viagens/, { timeout: 15000 }).catch(() => {});
  ok(pm.url().includes('/minhas-viagens'), 'Motorista entra direto em Minhas viagens');
  await pm.goto(`${BASE}/services`);
  await pm.waitForURL(/minhas-viagens/, { timeout: 15000 }).catch(() => {});
  ok(pm.url().includes('/minhas-viagens'), 'Motorista NÃO abre outras telas do sistema');
  await pm.getByText('Van Motorista E2E').first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await pm.getByText('Van Motorista E2E').first().isVisible().catch(() => false), 'Minhas viagens: mostra a viagem aprovada dele');
  const etapaCel = async (botao, confirmar, comFoto) => {
    await pm.getByRole('button', { name: botao }).first().click();
    const d = pm.getByRole('dialog');
    await d.getByTestId('gps-ok').waitFor({ timeout: 30000 }).catch(() => {});
    if (comFoto) {
      const semFoto = await d.getByRole('button', { name: confirmar }).isDisabled().catch(() => false);
      await d.getByTestId('foto-odometro').setInputFiles(FOTO);
      await d.getByAltText('Foto do odômetro').waitFor({ timeout: 10000 }).catch(() => {});
      await d.getByRole('button', { name: confirmar }).click();
      return semFoto;
    }
    await d.getByRole('button', { name: confirmar }).click();
    return true;
  };
  ok(await etapaCel('Registrar saída', 'Confirmar saída', true), 'Celular: saída exige a foto do odômetro');
  await pm.getByRole('button', { name: 'Cheguei ao destino' }).waitFor({ timeout: 20000 }).catch(() => {});
  await pm.waitForTimeout(1500);
  await pm.getByTestId('aguardando-envio').waitFor({ state: 'detached', timeout: 30000 }).catch(() => {});
  ok(await pm.getByRole('button', { name: 'Cheguei ao destino' }).isVisible().catch(() => false)
    && !(await pm.getByTestId('aguardando-envio').isVisible().catch(() => false)), 'Celular: saída enviada, viagem em andamento');
  // Sem sinal: destino e retorno ficam guardados no aparelho
  await mot.setOffline(true);
  await etapaCel('Cheguei ao destino', 'Confirmar chegada ao destino', false);
  await pm.getByRole('button', { name: 'Registrar retorno' }).first().waitFor({ timeout: 10000 }).catch(() => {});
  await etapaCel('Registrar retorno', 'Confirmar retorno', true);
  await pm.getByText(/2 registros aguardando envio/).waitFor({ timeout: 20000 }).catch(() => {});
  ok(/2 registros aguardando envio/.test(await pm.getByTestId('aguardando-envio').innerText().catch(() => '')),
    'Celular sem sinal: guarda as 2 etapas no aparelho');
  await mot.setOffline(false);
  await pm.getByTestId('aguardando-envio').waitFor({ state: 'detached', timeout: 60000 }).catch(() => {});
  ok(!(await pm.getByTestId('aguardando-envio').isVisible().catch(() => false)), 'Sinal voltou: etapas enviadas sozinhas');
  await pm.getByText('Concluída').first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await pm.getByText('Concluída').first().isVisible().catch(() => false), 'Celular: viagem concluída');
  await mot.close();

  // ─── Visitante sem login: painel público de transparência ────────────────
  const pub = await browser.newContext();
  const pp = await pub.newPage();
  let errosPublico = 0;
  pp.on('pageerror', (e) => { errosPublico++; console.log('  [erro na página pública]', e.message); });
  await pp.goto(`${BASE}/transparencia`);
  // Aqui nenhum atendimento terminou ainda: a página diz isso (o aviso só aparece depois que o banco responde).
  const semAtendimento = pp.getByText('Ainda não há atendimentos terminados neste ano.');
  await semAtendimento.waitFor({ timeout: 30000 }).catch(() => {});
  ok(await semAtendimento.isVisible().catch(() => false), 'Transparência abre SEM login');
  ok(!pp.url().includes('/login'), 'Transparência não redireciona para o login');
  const textoPublico = await pp.locator('body').innerText();
  ok(!/Produtor Ficticio|52998224725|529\.982/.test(textoPublico), 'Transparência não mostra nome nem CPF');
  ok(errosPublico === 0, 'Transparência sem erros na página');
  await pub.close();

  // ─── Operador (celular, com GPS) ─────────────────────────────────────────
  const opc = await browser.newContext({
    geolocation: GPS, permissions: ['geolocation'],
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  const po = await opc.newPage();
  po.on('pageerror', (e) => console.log('  [erro na página operador]', e.message));
  await entrar(po, 'operador.e2e@teste.local');
  await po.waitForURL((u) => u.pathname.startsWith('/operator'), { timeout: 30000 }).catch(() => {});
  ok(po.url().includes('/operator'), 'operador cai direto na tela do operador');

  await po.getByText(PRODUTOR).first().waitFor({ timeout: 30000 }).catch(() => {});
  ok(await po.getByText(PRODUTOR).first().isVisible(), 'operador vê o atendimento pendente');
  ok(await po.getByText('Produtor Fora E2E').first().isVisible().catch(() => false),
    'operador vê atendimento ATRIBUÍDO a ele fora dos assentamentos do cadastro');

  // ─── Sem sinal: o app abre do aparelho, com a lista e as telas do campo ───
  const swAtivo = await po.evaluate(() => Promise.race([
    navigator.serviceWorker.ready.then((r) => !!r.active), new Promise((k) => setTimeout(() => k(false), 15000)),
  ]));
  ok(swAtivo, 'operador: app guardado no aparelho');
  await po.reload();
  await po.getByText(PRODUTOR).first().waitFor({ timeout: 30000 }).catch(() => {});
  await po.waitForTimeout(6000); // lista gravada e "Minhas viagens" adiantada
  await opc.setOffline(true);
  await po.reload();
  await po.getByText(PRODUTOR).first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(await po.getByText(PRODUTOR).first().isVisible().catch(() => false), 'operador sem sinal: abre o app e vê a lista');
  await po.screenshot({ path: `${process.env.RUNNER_TEMP || '.'}/operador-sem-sinal.png` });
  const irPeloMenu = async (nome) => {
    if (!(await po.getByRole('button', { name: nome }).first().isVisible().catch(() => false))) await po.locator('header button').first().click({ timeout: 5000 });
    await po.getByRole('button', { name: nome }).first().click();
  };
  await irPeloMenu('Minhas viagens');
  await po.getByRole('heading', { name: /Minhas viagens/i }).first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(await po.getByRole('heading', { name: /Minhas viagens/i }).first().isVisible().catch(() => false)
    && !(await po.getByText('Você está sem internet').isVisible().catch(() => false)), 'operador sem sinal: Minhas viagens abre');
  await irPeloMenu('Meus Atendimentos');
  await po.getByText(PRODUTOR).first().waitFor({ timeout: 10000 }).catch(() => {});
  ok(await po.getByText(PRODUTOR).first().isVisible().catch(() => false), 'operador sem sinal: volta para a lista');
  await opc.setOffline(false);
  await po.reload();
  await po.getByText(PRODUTOR).first().waitFor({ timeout: 30000 }).catch(() => {});

  await cartao(po, PRODUTOR).getByRole('button', { name: 'Iniciar' }).click();
  await cartao(po, PRODUTOR).getByRole('button', { name: 'Finalizar' }).waitFor({ timeout: 30000 });
  ok(true, 'operador iniciou (botão Finalizar liberado)');

  // Finaliza SEM sinal; o envio acontece quando a internet volta (o banco é conferido no fim).
  await po.waitForTimeout(3000);
  await opc.setOffline(true);
  await cartao(po, PRODUTOR).getByRole('button', { name: 'Finalizar' }).click();
  const dialogo = po.getByRole('dialog');
  await dialogo.getByText('Finalizar Atendimento').waitFor({ timeout: 15000 });
  await dialogo.getByRole('button', { name: 'Finalizar' }).click();
  await po.waitForTimeout(8000);
  await opc.setOffline(false);
  // Aguarda a sincronização da fila (o atendimento some da lista de pendentes).
  await po.getByText(PRODUTOR).first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await po.waitForTimeout(3000);
  ok(!(await po.getByText(PRODUTOR).first().isVisible().catch(() => false)), 'operador finalizou sem sinal e o envio saiu sozinho (saiu dos pendentes)');

  // ─── CASO REAL 29/09: GPS impreciso (Rio Branco-AC) ao iniciar ────────────
  const FORA = 'Produtor Fora E2E';
  await opc.setGeolocation({ latitude: -9.97, longitude: -67.21, accuracy: 25000 });
  const t0 = Date.now();
  await cartao(po, FORA).getByRole('button', { name: 'Iniciar' }).click();
  await cartao(po, FORA).getByRole('button', { name: 'Finalizar' }).waitFor({ timeout: 30000 });
  const segs = (Date.now() - t0) / 1000;
  console.log(`  iniciar com GPS ruim levou ${segs.toFixed(1)} s`);
  ok(segs <= 14, 'GPS impreciso: iniciar não trava o operador (espera curta)');
  // Agora o GPS responde bem: ao finalizar, nova leitura vai para o atendimento
  await opc.setGeolocation({ latitude: -10.62, longitude: -51.62, accuracy: 15 });
  await cartao(po, FORA).getByRole('button', { name: 'Finalizar' }).click();
  const dlg2 = po.getByRole('dialog');
  await dlg2.getByText('Finalizar Atendimento').waitFor({ timeout: 15000 });
  await dlg2.getByRole('button', { name: 'Finalizar' }).click();
  await po.getByText(FORA).first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await po.waitForTimeout(3000);
  ok(!(await po.getByText(FORA).first().isVisible().catch(() => false)), 'GPS impreciso: finalizou normalmente');

  // ─── Logística: Início (odômetro) → Carregamento → Entrega → Finalização ──
  const LOG = 'Produtor Logistica E2E';
  const etapa = async (botao, titulo, confirmar, gps) => {
    await opc.setGeolocation({ ...gps, accuracy: 10 });
    await cartao(po, LOG).getByRole('button', { name: botao, exact: true }).click();
    const d = po.getByRole('dialog').filter({ hasText: titulo });
    await d.waitFor({ timeout: 15000 });
    await d.locator('input[type=file]').setInputFiles(FOTO);
    await d.getByRole('button', { name: confirmar, exact: true }).click();
    await d.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  };
  const botaoLog = (nome) => cartao(po, LOG).getByRole('button', { name: nome, exact: true });
  await po.getByText(LOG).first().waitFor({ timeout: 30000 }).catch(() => {});
  await etapa('Iniciar', 'Iniciar — odômetro', 'Iniciar', { latitude: -10.60, longitude: -51.60 });
  await botaoLog('Carregamento').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await botaoLog('Carregamento').isVisible().catch(() => false), 'Logística: iniciou com foto do odômetro → Carregamento');
  await etapa('Carregamento', 'Carregamento', 'Registrar carregamento', { latitude: -10.55, longitude: -51.55 });
  await botaoLog('Entrega').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await botaoLog('Entrega').isVisible().catch(() => false), 'Logística: carregamento → Entrega');
  ok((await botaoLog('Finalizar').count()) === 0, 'Logística: Finalizar só depois da entrega');
  await etapa('Entrega', 'Entrega na propriedade', 'Registrar entrega', { latitude: -10.66, longitude: -51.66 });
  await botaoLog('Finalizar').waitFor({ timeout: 30000 }).catch(() => {});
  ok(await botaoLog('Finalizar').isVisible().catch(() => false), 'Logística: entrega NÃO finaliza (segue em execução)');
  await etapa('Finalizar', 'Finalizar — odômetro', 'Finalizar', { latitude: -10.64, longitude: -51.57 });
  await po.getByText(LOG).first().waitFor({ state: 'hidden', timeout: 30000 }).catch(() => {});
  await po.waitForTimeout(3000);
  ok(!(await po.getByText(LOG).first().isVisible().catch(() => false)), 'Logística: finalizou com foto do odômetro');
  await opc.close();

  // ─── Escritório: confere as fotos do odômetro e digita o km (Frota) ──────
  // Sem o cache do aparelho: a simulação de arquivo sumido (no fim) precisa chegar à página.
  const adm2 = await browser.newContext({ serviceWorkers: 'block' });
  const pk = await adm2.newPage();
  pk.on('pageerror', (e) => console.log('  [erro na página admin]', e.message));
  await entrar(pk, 'admin.e2e@teste.local');
  // A finalização do operador sincroniza em segundo plano: espera o atendimento ficar concluído.
  let quadroKm = false;
  for (let t = 0; t < 8 && !quadroKm; t++) {
    await pk.goto(`${BASE}/services?detail=e2e00000-0000-0000-0000-000000000034`);
    await pk.getByText('Km do odômetro').first().waitFor({ timeout: 10000 }).catch(() => {});
    quadroKm = await pk.getByText('Km do odômetro').first().isVisible().catch(() => false);
  }
  ok(quadroKm, 'Logística: escritório vê o quadro "Km do odômetro" no atendimento finalizado');
  await pk.getByLabel('Partida (km inicial)').fill('125.430');
  await pk.getByLabel('Finalização (km final)').fill('125.000');
  ok(await pk.getByText(/não pode ser menor/).first().isVisible().catch(() => false), 'Logística: km final menor que a partida é recusado');
  await pk.getByLabel('Finalização (km final)').fill('125.512');
  ok(await pk.getByText('Percorridos: 82 km').first().isVisible().catch(() => false), 'Logística: mostra a distância percorrida');
  await pk.getByRole('button', { name: 'Salvar km' }).click();
  await pk.getByText('Km do odômetro salvo').first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pk.getByText('Km do odômetro salvo').first().isVisible().catch(() => false), 'Logística: km do odômetro salvo');

  // ─── Atendimentos no celular: pôr na fila de quem não costuma atender o lugar ──
  await pk.setViewportSize({ width: 390, height: 820 });
  await pk.goto(`${BASE}/services`);
  await pk.getByText('Produtora Espera E2E').first().click({ timeout: 30000 });
  const fichaCel = pk.getByRole('dialog');
  await fichaCel.getByText('De outro lugar').first().click({ timeout: 15000 });
  ok(await fichaCel.getByRole('button', { name: /^Pôr na fila de/ }).isEnabled().catch(() => false), 'Atendimentos: operador de outro lugar pode ser escolhido');
  ok(await pk.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Atendimentos no celular: nada passa da largura da tela');
  await fichaCel.getByRole('button', { name: /^Pôr na fila de/ }).click();
  await pk.getByRole('heading', { name: 'Ninguém que pagou está esperando' }).waitFor({ timeout: 20000 }).catch(() => {});
  ok(await pk.getByRole('heading', { name: 'Ninguém que pagou está esperando' }).first().isVisible().catch(() => false), 'Atendimentos: posto na fila, sai de quem espera');
  await pk.getByRole('tab', { name: /Na fila/ }).click();
  await pk.getByText('Produtora Espera E2E').first().waitFor({ timeout: 15000 }).catch(() => {});
  ok(await pk.getByText('Produtora Espera E2E').first().isVisible().catch(() => false), 'Atendimentos: aparece em "Na fila"');
  // Quem atende o assentamento é definido aqui, não em Colaboradores.
  await pk.getByRole('button', { name: 'Mais opções' }).click();
  await pk.getByRole('menuitem', { name: 'Operador do assentamento' }).click();
  const quadro = pk.getByRole('dialog');
  const escolher = async (campo, nome) => { await quadro.getByLabel(campo, { exact: true }).click(); await pk.getByRole('option', { name: nome }).click(); };
  await escolher('Assentamento', 'PA Fora E2E');
  ok(await quadro.getByText('Ninguém ainda.').isVisible().catch(() => false), 'Operador do assentamento: mostra que ninguém atende ainda');
  await escolher('Operador', /^Operador E2E/);
  await quadro.getByRole('button', { name: 'Definir para PA Fora E2E' }).click({ timeout: 15000 });
  await quadro.waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  ok(!(await quadro.isVisible().catch(() => false)), 'Operador do assentamento: definido em Atendimentos');
  await pk.setViewportSize({ width: 1280, height: 720 });

  // ─── Aba aberta durante uma atualização: o arquivo da tela mudou de nome ──
  await pk.goto(`${BASE}/dashboard`);
  await pk.getByRole('button', { name: 'Assentamentos', exact: true }).first().waitFor({ timeout: 20000 });
  await pk.getByRole('region', { name: 'Atendimentos finalizados' }).waitFor({ timeout: 20000 }).catch(() => {});
  ok(/^[1-9]/.test(await pk.getByRole('region', { name: 'Atendimentos finalizados' }).locator('[data-numero]').innerText().catch(() => ''))
    && !(await pk.getByRole('region', { name: 'Onde esperam a máquina' }).count()), 'Painel: conta o finalizado do mês e tira quem entrou na fila');
  let sumiu = 0;
  await adm2.route('**/assets/SettlementsPage-*.js', (r) => (sumiu++ < 1 ? r.fulfill({ status: 404, body: '' }) : r.continue()));
  await pk.getByRole('button', { name: 'Assentamentos', exact: true }).first().click();
  await pk.getByRole('heading', { name: /Assentamentos/i }).first().waitFor({ timeout: 20000 }).catch(() => {});
  ok(sumiu > 0 && await pk.getByRole('heading', { name: /Assentamentos/i }).first().isVisible().catch(() => false),
    'Atualização com o sistema aberto: a tela abre na versão nova');

  // ─── DAMs: o pago no posto fica fora das somas; a DAM paga entra ──────────
  const vk = (l) => l.first().waitFor({ timeout: 20000 }).then(() => true, () => false);
  const recebido = pk.getByRole('region', { name: 'Recebido em DAMs' });
  const registrar = async (nome, valor, posto) => {
    await pk.getByRole('button', { name: 'Registrar pagamento', exact: true }).first().click();
    const j = pk.getByRole('dialog');
    await j.getByLabel('Buscar o produtor').fill(nome);
    await j.getByRole('button', { name: new RegExp(`^${nome}`) }).first().click({ timeout: 20000 });
    if (posto) await j.getByRole('button', { name: 'Direto no posto' }).click();
    else await j.locator('input[type=file]').setInputFiles(FOTO);
    await j.getByLabel('Valor pago (R$)').fill(valor);
    await j.getByRole('button', { name: 'Salvar pagamento' }).click();
    await j.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
    return !(await j.isVisible().catch(() => false));
  };
  await pk.goto(`${BASE}/dam`);
  ok(await vk(recebido.getByText('R$ 0,00')), 'DAMs: começa sem nada recebido');
  ok(await registrar(PRODUTOR, '350,00', true), 'DAMs: combustível pago no posto registrado sem comprovante');
  ok(await vk(pk.getByText('1 serviço', { exact: true })) && await recebido.getByText('R$ 0,00').first().isVisible().catch(() => false), 'DAMs: o pago no posto não entra no recebido');
  ok(await registrar('Produtor Logistica E2E', '270,80', false), 'DAMs: DAM paga registrada com comprovante');
  ok(await vk(recebido.getByText('R$ 270,80')), 'DAMs: a DAM paga entra no recebido do mês');
  await pk.setViewportSize({ width: 390, height: 844 });
  await pk.waitForTimeout(1200);
  ok(await recebido.locator('button[aria-pressed="true"] [data-barra]').evaluate((b) => b.getBoundingClientRect().height > 40)
    && await pk.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'DAMs no celular: as barras aparecem e nada passa da largura');
  await pk.setViewportSize({ width: 1280, height: 720 });
  await pk.getByRole('button', { name: /Pago no posto/ }).click();
  ok(await vk(pk.getByRole('dialog').getByText(PRODUTOR)), 'DAMs: a lista separada mostra quem pagou no posto');
  await pk.getByRole('dialog').getByRole('button', { name: 'Completar' }).click();
  const completar = pk.getByRole('dialog', { name: 'Pagamento registrado' });
  await completar.locator('input[type=file]').setInputFiles(FOTO);
  await completar.getByRole('button', { name: 'Salvar correção' }).click();
  ok(await vk(pk.getByRole('button', { name: 'Ver comprovante' })), 'DAMs: o comprovante do posto pode ser anexado depois');
  await completar.waitFor({ state: 'hidden', timeout: 20000 });
  // O primeiro Esc fecha o aviso de "salvo"; o seguinte, a lista.
  for (let k = 0; k < 4 && await pk.getByRole('dialog').count(); k++) { await pk.keyboard.press('Escape'); await pk.waitForTimeout(500); }
  await pk.getByRole('button', { name: 'Mais opções' }).click();
  await pk.getByRole('menuitem', { name: 'Usar a tela antiga' }).click();
  await pk.getByRole('button', { name: 'Usar a tela nova' }).click({ timeout: 20000 });
  ok(await vk(recebido.getByText('R$ 270,80')), 'DAMs: ida e volta à tela antiga');
  // ─── Ajuda: cada página abre a sua ─────────────────────────────────────────
  const semAjuda = [];
  for (const [rota, nome] of [['/dashboard', 'Painel'], ['/services', 'Atendimentos'], ['/dam', 'DAMs'], ['/frota?aba=viagens', 'Viagens'], ['/deliveries', 'Entregas'], ['/transparencia', 'Portal da Transparência']]) {
    await pk.goto(`${BASE}${rota}`);
    await pk.waitForLoadState('networkidle').catch(() => {});
    await pk.getByRole('button', { name: 'Ajuda?' }).click({ timeout: 20000 }).catch(() => {});
    if (!await vk(pk.getByRole('dialog').getByRole('heading', { name: nome, exact: true }))) semAjuda.push(rota);
    await pk.keyboard.press('Escape');
  }
  // A última página aberta é a Transparência, agora com atendimentos terminados.
  ok(await vk(pk.getByText(/^atendimentos? realizados?$/)), 'Transparência: mostra os atendimentos terminados');
  ok(!semAjuda.length, `Ajuda: abre com as instruções da página${semAjuda.length ? ' (falhou em ' + semAjuda.join(', ') + ')' : ''}`);
  await adm2.close();
} catch (e) {
  falhas++;
  console.log('✗ erro inesperado:', e.message);
} finally {
  await browser.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : '\nFluxo principal OK');
process.exit(falhas ? 1 : 0);
