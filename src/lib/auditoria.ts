/** Auditoria: transforma cada linha do histórico em uma frase e refaz a ficha passo a passo. */
import { dinheiro } from '@/lib/dams';
import { chaveDoDia, lerDia, nomeDoDia } from '@/lib/calendario';

export type Assunto = 'valores' | 'exclusoes' | 'acessos';
export type Passo = 'dia' | 'semana' | 'mes';
export interface Mudanca {
  id: string; em: string; quem: string | null; tabela: string; acao: string; registro: string | null; ref: string | null; nome: string | null; servico: string | null;
  campos: string[]; antes: Record<string, unknown>; depois: Record<string, unknown>;
}
export interface ParteDoDiario { total: number; quadros: Record<'tudo' | Assunto, number>; colunas: { ini: string; n: number }[]; anterior: string | null; nomes: Record<string, string>; linhas: Mudanca[] }
export interface Historia { total: number; nomes: Record<string, string>; passos: Omit<Mudanca, 'ref' | 'nome' | 'servico'>[] }
type Nomes = Record<string, string>;

/** Cada módulo: o nome no filtro e como entra na frase ("o atendimento de Fulano"). */
const MODULOS: Record<string, [filtro: string, naFrase: string]> = {
  services: ['Atendimentos', 'o atendimento de'], producers: ['Produtores', 'o cadastro de'], deliveries: ['Entregas', 'a entrega de'], patrimony: ['Patrimônio', 'o patrimônio'],
  profiles: ['Colaboradores', 'o cadastro de'], user_roles: ['Acessos', 'o acesso de'], 'auth.users': ['Senhas', 'a senha de'],
  producer_properties: ['Propriedades', 'a propriedade'], producer_property_photos: ['Fotos de propriedades', 'a foto da propriedade de'], service_photos: ['Fotos dos atendimentos', 'a foto do atendimento de'], delivery_documents: ['Termos de entrega', 'o termo de entrega de'],
  indicadores: ['Indicações', 'o cadastro de'], sefaz_comprovantes: ['Comprovantes da SEFAZ', 'um comprovante da SEFAZ'], oficios: ['Ofícios', 'o ofício'], oficio_arquivos: ['Arquivos de ofício', 'o arquivo do ofício'], oficio_modelos: ['Modelos de ofício', 'o modelo de ofício'],
  associacoes: ['Associações', 'a associação'], associacao_documentos: ['Documentos de associação', 'um documento da associação'], associacao_checklist_itens: ['Checklist de associações', 'o item do checklist'], associacao_dispensas: ['Itens dispensados', 'uma dispensa da associação'], associacao_cessoes: ['Cessões de máquina', 'a cessão de máquina para'], associacao_atendimentos: ['Atendimentos de associação', 'o atendimento da associação'],
  machinery: ['Veículos e máquinas', 'o veículo'], machinery_refuels: ['Abastecimentos', 'o abastecimento de'], machinery_maintenance: ['Manutenções', 'a manutenção de'], fleet_documents: ['Documentos da frota', 'um documento de'], condutores: ['Condutores', 'o condutor'], termos_responsabilidade: ['Termos de responsabilidade', 'o termo de responsabilidade de'], viagens: ['Viagens', 'a viagem de'], multas: ['Multas', 'a multa de'],
  vitrine_fornecedores: ['Conecta: fornecedores', 'o fornecedor'], vitrine_ofertas: ['Conecta: ofertas', 'a oferta de'], vitrine_documentos: ['Conecta: documentos', 'um documento de'],
};
// Colaboradores, acessos e senhas já têm o quadro "Acessos e senhas".
export const FILTRO_MODULOS = ['services', 'producers', 'deliveries', 'patrimony', 'indicadores', 'machinery', 'viagens', 'associacoes', 'sefaz_comprovantes'].map((id) => ({ id, nome: MODULOS[id][0] }));
export const FILTRO_ACOES = [{ id: 'INSERT', nome: 'Cadastros' }, { id: 'UPDATE', nome: 'Alterações' }, { id: 'DELETE', nome: 'Exclusões' }];
export const nomeDoModulo = (t: string) => MODULOS[t]?.[0] ?? t.replace(/_/g, ' ');

const CAMPOS: Record<string, string> = {
  status: 'Situação', name: 'Nome', nome: 'Nome', producer_id: 'Produtor', demand_type_id: 'Serviço', settlement_id: 'Assentamento', gleba_id: 'Gleba', location_id: 'Localidade', location_name: 'Localidade', property_id: 'Propriedade', property_name: 'Propriedade', property_size: 'Tamanho da propriedade',
  scheduled_date: 'Pedido em', appointment_date: 'Marcado para', operator_id: 'Operador', machinery_id: 'Máquina', responsible_technician_id: 'Responsável técnico', indicado_por: 'Indicado por', purpose: 'Finalidade', priority: 'Prioridade', notes: 'Observações', completion_notes: 'Observações do fim',
  started_at: 'Começou em', completed_at: 'Finalizado em', worked_hours: 'Horas', worked_area: 'Área (ha)', fuel_liters: 'Diesel (litros)', distance_km: 'Distância (km)', fuel_consumption_per_km: 'Consumo por km', cancelled_at: 'Cancelado em', cancellation_reason: 'Motivo do cancelamento',
  comunicado_emitido: 'Comunicado', comunicado_em: 'Comunicado em', dam_issued: 'DAM emitida', dam_issued_at: 'DAM emitida em', dam_value: 'Valor da DAM', dam_paid: 'DAM paga', dam_paid_at: 'DAM paga em', dam_receipt_url: 'Comprovante da DAM', dam_revisao_em: 'Em revisão desde', dam_revisao_por: 'Informado por', dam_revisao_pago_em: 'Pagamento informado',
  posto_valor: 'Valor pago no posto', posto_pago_em: 'Pago no posto em', posto_comprovante: 'Comprovante do posto', posto_sem_data: 'Posto sem dia anotado', posto_registrado_por: 'Posto registrado por', posto_revisao_em: 'Posto em revisão desde',
  restituicao_status: 'Restituição', restituicao_valor: 'Valor da restituição', restituicao_motivo: 'Motivo da restituição', restituicao_oficio: 'Ofício da restituição', restituicao_oficio_id: 'Ofício da restituição', restituicao_solicitada_em: 'Restituição pedida em', restituicao_confirmada_em: 'Restituição feita em', restituicao_confirmada_por: 'Restituição confirmada por',
  limestone_quantity: 'Calcário (toneladas)', limestone_paid: 'Calcário pago', limestone_order_url: 'Pedido do calcário', loading_order_url: 'Ordem de carregamento', loaded_at: 'Carregado em', delivered_at: 'Entregue em', input_quantity: 'Quantidade do insumo', quantity: 'Quantidade', delivery_date_start: 'Entrega de', delivery_date_end: 'Entrega até',
  phone: 'Telefone', telefone: 'Telefone', email: 'E-mail', cpf_encrypted: 'CPF', cpf: 'CPF', caf: 'CAF', dap_cap: 'DAP/CAF', latitude: 'Latitude', longitude: 'Longitude',
  job_title: 'Cargo', role: 'Tipo de acesso', is_active: 'Ativo', avatar_url: 'Foto', foto_url: 'Foto', senha_redefinida: 'Senha', funcao: 'Função', cargo: 'Cargo', partido: 'Partido', nascimento: 'Nascimento', naturalidade: 'Naturalidade', biografia: 'Biografia', link: 'Página', user_id: 'Pessoa',
  category: 'Categoria', categoria: 'Categoria', condition: 'Estado de conservação', location: 'Local', responsible_name: 'Responsável', responsible_phone: 'Telefone do responsável', patrimony_number: 'Nº do patrimônio', patrimony_number_state: 'Nº do Estado', chassis: 'Chassi', acquisition_date: 'Comprado em', value: 'Valor de compra', current_value: 'Valor atual', written_off: 'Baixa', description: 'Descrição', image_url: 'Foto 1', image_url_2: 'Foto 2', image_url_3: 'Foto 3',
  storage_path: 'Foto', captured_at: 'Tirada em', event_type: 'Momento', odometer_km: 'Km do painel', note: 'Anotação', file_name: 'Arquivo', file_path: 'Arquivo guardado', arquivo_nome: 'Arquivo', arquivo_path: 'Arquivo guardado', mes: 'Mês',
  numero: 'Número', ano: 'Ano', data_oficio: 'Data do ofício', destinatario: 'Destinatário', assunto: 'Assunto', situacao: 'Situação', descricao: 'Descrição', conteudo_html: 'Texto', placa: 'Placa', marca: 'Marca', modelo: 'Modelo', renavam: 'Renavam', hodometro_atual: 'Hodômetro', horimetro_atual: 'Horímetro',
  destino: 'Destino', origem: 'Saída de', finalidade: 'Finalidade', valor: 'Valor', preco: 'Preço', matricula: 'Matrícula', cnh_numero: 'CNH', cnh_categoria: 'Categoria da CNH', cnh_validade: 'Validade da CNH', sigla: 'Sigla', cnpj: 'CNPJ', endereco: 'Endereço', presidente_nome: 'Presidente', presidente_telefone: 'Telefone do presidente', observacoes: 'Observações', observacao: 'Observação',
};
export const nomeDoCampo = (c: string) => CAMPOS[c] ?? (c[0].toUpperCase() + c.slice(1)).replace(/_id$/, '').replace(/_/g, ' ');

const SITUACAO: Record<string, string> = { pending: 'Esperando', proximo: 'Próximo', in_progress: 'Em execução', completed: 'Finalizado', cancelled: 'Cancelado' };
const PALAVRAS: Record<string, Record<string, string>> = {
  status: SITUACAO, role: { admin: 'Equipe interna', operator: 'Operador', motorista: 'Motorista' },
  restituicao_status: { pendente: 'Pendente', confirmada: 'Devolvida' }, event_type: { start: 'Começo', finish: 'Fim', loading: 'Carregamento' },
  priority: { low: 'Baixa', medium: 'Média', high: 'Alta' }, condition: { otimo: 'Ótimo', bom: 'Bom', ruim: 'Ruim', pessimo: 'Péssimo' }, situacao: { ativa: 'Ativa', emitido: 'Emitido', validada: 'Validada', disponivel: 'Disponível', rascunho: 'Rascunho' }, senha_redefinida: { true: 'Provisória' },
};
const DINHEIRO = /^(value|current_value|dam_value|posto_valor|restituicao_valor|valor|preco)$/;
const SENHA = 'senha_redefinida';
export const VAZIO = 'Vazio';
/** O valor como a pessoa lê: nome no lugar de código, data do Brasil, R$ e sim ou não. */
export function lerValorDoCampo(campo: string, v: unknown, nomes: Nomes): string {
  if (v === null || v === undefined || v === '') return VAZIO;
  if (v === '•') return /cpf|cnh/.test(campo) ? 'Preenchido' : campo === 'conteudo_html' ? 'Escrito' : 'Anexado';
  const palavra = PALAVRAS[campo]?.[String(v)];
  if (palavra) return palavra;
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (DINHEIRO.test(campo)) return dinheiro(v as number);
  if (typeof v === 'number') return v.toLocaleString('pt-BR', { maximumFractionDigits: /itude$/.test(campo) ? 6 : 2, useGrouping: !/^(ano|numero)/.test(campo) });
  if (Array.isArray(v)) return v.join(', ') || VAZIO;
  if (typeof v === 'object') return 'Preenchido';
  const t = String(v), d = /^(\d{4}-\d{2}-\d{2})([ T]\d{2}:\d{2})?/.exec(t);
  if (d) return d[2] ? new Date(t.replace(' ', 'T')).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : d[1].split('-').reverse().join('/');
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(t)) return nomes[t] ?? 'Não está mais no sistema';
  return t;
}
/** O que foi trocado sem o valor poder aparecer: "Anexado" para "Anexado" não diz nada. */
export function troca(campo: string, antes: unknown, depois: unknown, nomes: Nomes): { antes: string; depois: string } {
  if (campo === SENHA) return { antes: 'A de antes', depois: 'Provisória' };
  const a = lerValorDoCampo(campo, antes, nomes), d = lerValorDoCampo(campo, depois, nomes);
  return { antes: a, depois: antes === '•' && depois === '•' ? 'Trocado' : d };
}

// O que é só controle interno, ou que repete outro campo ao lado.
const INTERNO = new Set(['id', 'updated_at', 'created_at', 'position', 'sync_status', 'secretaria_id', 'created_by', 'updated_by', 'arquivo_versao', 'arquivo_tamanho', 'conteudo_atualizado_em', 'size_bytes', 'mime_type', 'uploaded_by', 'accuracy_m', 'service_id', 'modelo_id', 'preco_atualizado_em']);
/** Os campos que valem mostrar. Se só mudou controle interno, mostra assim mesmo: nada fica escondido. */
export function camposVisiveis(campos: string[]): string[] {
  const l = campos.filter((c) => !INTERNO.has(c));
  return l.length ? l : campos;
}

/** O verbo da mudança e o que vem antes do nome: ["finalizou", "o atendimento de"]. */
function verbo(m: Pick<Mudanca, 'tabela' | 'acao' | 'campos' | 'antes' | 'depois'>): [string, string] {
  const oque = MODULOS[m.tabela]?.[1] ?? nomeDoModulo(m.tabela).toLowerCase(), tem = (c: string) => m.campos.includes(c), d = m.depois, a = m.antes;
  const simples = (c: string) => m.campos.length > 0 && camposVisiveis(m.campos).every((x) => x === c);
  if (m.acao === 'PASSWORD_RESET') return ['deu uma senha provisória para', ''];
  if (m.acao === 'INSERT') return [m.tabela === 'user_roles' ? 'liberou' : /photos|documents|documentos|comprovantes|arquivos/.test(m.tabela) ? 'anexou' : 'cadastrou', oque === 'o cadastro de' ? '' : oque];
  if (m.acao === 'DELETE') return ['excluiu', oque];
  if (m.tabela === 'services') {
    if (tem('status')) {
      if (d.status === 'completed') return ['finalizou', oque];
      if (d.status === 'cancelled') return ['cancelou', oque];
      if (a.status === 'cancelled' || a.status === 'completed') return ['reabriu', oque];
      if (d.status === 'in_progress') return ['começou', oque];
      if (d.status === 'proximo') return ['pôs na fila', oque];
      return ['voltou para a espera', oque];
    }
    if (tem('dam_paid')) return d.dam_paid ? ['marcou como paga', 'a DAM de'] : ['desmarcou o pagamento', 'da DAM de'];
    if (tem('posto_pago_em') || tem('posto_valor')) return d.posto_pago_em || d.posto_valor ? ['registrou o pagamento no posto', 'de'] : ['tirou o pagamento no posto', 'de'];
    if (tem('dam_issued')) return d.dam_issued ? ['emitiu', 'a DAM de'] : ['desfez a emissão', 'da DAM de'];
    if (tem('restituicao_status')) return ['mudou a restituição', 'de'];
    if (tem('dam_value')) return ['mudou o valor', 'da DAM de'];
    if (tem('comunicado_emitido')) return d.comunicado_emitido ? ['emitiu o comunicado', 'de'] : ['desfez o comunicado', 'de'];
    if (simples('operator_id')) return [!a.operator_id ? 'escolheu o operador' : d.operator_id ? 'trocou o operador' : 'tirou o operador', 'de'];
  }
  if (m.tabela === 'deliveries' && tem('status')) return d.status === 'completed' ? ['finalizou', oque] : ['mudou a situação', 'da entrega de'];
  if (tem('is_active')) return [d.is_active ? 'ativou' : 'desativou', oque];
  if (simples('phone') || simples('telefone')) return ['mudou o telefone', 'de'];
  if (simples('job_title')) return ['mudou o cargo', 'de'];
  if (simples('avatar_url') || simples('foto_url')) return ['trocou a foto', 'de'];
  if (tem('settlement_id') && camposVisiveis(m.campos).every((c) => ['settlement_id', 'gleba_id', 'location_name', 'location_id'].includes(c))) return ['mudou o lugar', 'de'];
  return ['mudou', oque];
}
export const SISTEMA = 'Sistema';
export interface Frase { quem: string; acao: string; alvo: string }
/** "Fulano" + "finalizou o atendimento de" + "Beltrano". */
export function frase(m: Pick<Mudanca, 'tabela' | 'acao' | 'campos' | 'antes' | 'depois' | 'quem'>, alvo: string, nomes: Nomes): Frase {
  const [v, o] = verbo(m), semAlvo = m.tabela === 'sefaz_comprovantes';
  return { quem: m.quem ? nomes[m.quem] ?? 'Usuário excluído' : SISTEMA, acao: [v, o].filter(Boolean).join(' '), alvo: semAlvo ? '' : alvo };
}
/** De quem ou do que é o registro. Propriedade, item e afins têm nome próprio; o resto leva o nome do dono. */
export const tituloDaMudanca = (m: Pick<Mudanca, 'nome' | 'ref'>, nomes: Nomes) => m.nome || (m.ref && nomes[m.ref]) || 'um registro que não existe mais';
export const textoDaFrase = (f: Frase) => [f.quem, f.acao, f.alvo].filter(Boolean).join(' ');

export type Tom = 'novo' | 'mudou' | 'excluiu' | 'acesso';
export const tomDa = (m: Pick<Mudanca, 'acao' | 'tabela'>): Tom => (m.acao === 'DELETE' ? 'excluiu' : m.acao === 'PASSWORD_RESET' || ['user_roles', 'profiles'].includes(m.tabela) ? 'acesso' : m.acao === 'INSERT' ? 'novo' : 'mudou');

/** Mudanças seguidas da mesma pessoa, com a mesma ação, viram um grupo: cem cadastros de uma carga não enterram o resto do dia. */
export interface Grupo { primeira: Mudanca; resto: Mudanca[] }
export function agrupar(linhas: Mudanca[], nomes: Nomes): Grupo[] {
  const grupos: Grupo[] = []; let chave = '';
  for (const m of linhas) {
    const f = frase(m, '', nomes), k = [f.quem, f.acao, chaveDoDia(new Date(m.em))].join('|');
    if (k === chave) grupos[grupos.length - 1].resto.push(m); else { grupos.push({ primeira: m, resto: [] }); chave = k; }
  }
  // Dois ou três iguais cabem na tela; só a partir do quarto vale recolher.
  return grupos.flatMap((g) => (g.resto.length >= 3 ? [g] : [g.primeira, ...g.resto].map((primeira) => ({ primeira, resto: [] as Mudanca[] }))));
}

/** A ficha do registro em cada passo. O primeiro é "como estava antes", quando o cadastro é mais velho que o histórico. */
export interface Quadro { passo: Historia['passos'][number] | null; ficha: { campo: string; valor: string; antes: string | null }[] }
export function refazer(h: Historia): Quadro[] {
  const primeiro = h.passos[0];
  if (!primeiro) return [];
  const usados = new Set<string>(), cheio = (v: unknown) => v !== null && v !== undefined && v !== '' && v !== false;
  h.passos.forEach((p) => { [p.antes, p.depois].forEach((o) => Object.entries(o).forEach(([k, v]) => { if (cheio(v) && k in CAMPOS && !INTERNO.has(k)) usados.add(k); })); camposVisiveis(p.campos).forEach((k) => usados.add(k)); });
  const ordem = Object.keys(CAMPOS), campos = [...usados].sort((a, b) => (ordem.indexOf(a) + 1 || 999) - (ordem.indexOf(b) + 1 || 999));
  const ficha = (estado: Record<string, unknown>, p: Historia['passos'][number] | null) => campos.map((campo) => {
    const mudou = !!p && (p.campos.includes(campo) || (campo === SENHA && p.acao === 'PASSWORD_RESET')), t = mudou ? troca(campo, p.antes[campo], estado[campo], h.nomes) : null;
    return { campo, valor: t?.depois ?? lerValorDoCampo(campo, estado[campo], h.nomes), antes: t?.antes ?? null };
  }).filter((x) => x.antes !== null || x.valor !== VAZIO);
  const quadros: Quadro[] = []; let estado: Record<string, unknown> = {};
  // Cada parte do registro (cadastro, acesso) que já existia entra no ponto de partida.
  const vistas = new Set<string>();
  h.passos.forEach((p) => { if (!vistas.has(p.tabela)) { vistas.add(p.tabela); if (p.acao !== 'INSERT') estado = { ...estado, ...p.antes }; } });
  if (primeiro.acao !== 'INSERT' && Object.keys(estado).length) quadros.push({ passo: null, ficha: ficha(estado, null) });
  h.passos.forEach((p) => { if (p.acao !== 'DELETE') estado = { ...estado, ...p.depois }; quadros.push({ passo: p, ficha: ficha(estado, p) }); delete estado[SENHA]; });
  return quadros;
}

const curto = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('pt-BR', o).replace('.', '');
/** O que vai embaixo de cada coluna: "sex 25", "21/12" ou "dez". */
export function nomeDaColuna(ini: string, passo: Passo, hoje = new Date()): string {
  const d = lerDia(ini);
  if (passo === 'mes') return curto(d, { month: 'short' });
  if (passo === 'semana') return ini.slice(8) + '/' + ini.slice(5, 7);
  return ini === chaveDoDia(hoje) ? 'hoje' : `${curto(d, { weekday: 'short' })} ${d.getDate()}`;
}
export function colunaPorExtenso(ini: string, passo: Passo, hoje = new Date()): string {
  const d = lerDia(ini);
  if (passo === 'mes') return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  if (passo === 'semana') return `semana de ${ini.split('-').reverse().join('/')}`;
  return diaPorExtenso(ini, hoje);
}
/** "Hoje, 25 de dezembro"; de outro ano, com o ano junto. */
export const diaPorExtenso = (dia: string, hoje = new Date()) => `${nomeDoDia(dia, hoje)}, ${lerDia(dia).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(dia.slice(0, 4) !== String(hoje.getFullYear()) && { year: 'numeric' }) })}`;
/** O período das sete colunas: "19 a 25 de dezembro", "junho a dezembro de 2026". */
export function periodo(de: string, ate: string, passo: Passo, hoje = new Date()): string {
  const a = lerDia(de), b = lerDia(ate);
  if (passo === 'semana') b.setDate(b.getDate() + 6);
  const ano = a.getFullYear() !== b.getFullYear(), fora = b.getFullYear() !== hoje.getFullYear(), mes = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long' });
  if (passo === 'mes') return `${mes(a)}${ano ? ` de ${a.getFullYear()}` : ''} a ${mes(b)} de ${b.getFullYear()}`;
  return `${a.getDate()}${mes(a) !== mes(b) ? ` de ${mes(a)}` : ''}${ano ? ` de ${a.getFullYear()}` : ''} a ${b.getDate()} de ${mes(b)}${ano || fora ? ` de ${b.getFullYear()}` : ''}`;
}
/** A tela que mostra o registro, quando existe uma que abre direto nele. */
export function enderecoDoRegistro(m: Pick<Mudanca, 'tabela' | 'registro' | 'ref'>): string | null {
  if (m.tabela === 'services') return `/services?detail=${m.registro}`;
  if (m.tabela === 'service_photos') return m.ref && `/services?detail=${m.ref}`;
  if (m.tabela === 'deliveries') return `/deliveries?detail=${m.registro}`;
  if (m.tabela === 'delivery_documents') return m.ref && `/deliveries?detail=${m.ref}`;
  return null;
}
/** Sete colunas para trás ou para a frente, sem passar de hoje. Devolve nulo quando volta ao período de hoje. */
export function outroPeriodo(ate: string | null, passo: Passo, sentido: -1 | 1, hoje = new Date()): string | null {
  const d = ate ? lerDia(ate) : new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12);
  if (passo === 'mes') { d.setDate(1); d.setMonth(d.getMonth() + 7 * sentido); } else d.setDate(d.getDate() + (passo === 'semana' ? 49 : 7) * sentido);
  // Compara o começo do dia, da semana (segunda) ou do mês.
  const comeco = (x: Date) => { const y = new Date(x); if (passo === 'mes') y.setDate(1); if (passo === 'semana') y.setDate(y.getDate() - ((y.getDay() + 6) % 7)); return chaveDoDia(y); };
  return comeco(d) >= comeco(hoje) ? null : chaveDoDia(d);
}
export const hora = (em: string) => new Date(em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
