import { isValidDocument, onlyDigits } from '@/lib/documents';
import { COLUMN_DEFS } from '@/utils/importTemplate';
import { norm, PRIORITY_MAP, STATUS_MAP, type ServicePriority, type ServiceStatus } from '@/utils/importParser';

/** Importar planilha: ler o arquivo, juntar as dúvidas por assunto e montar o que vai para o banco. */
export const LIMITE = 1000;
export interface Nome { id: string; name: string; ativo?: boolean }
export interface Listas { servicos: Nome[]; assentamentos: Nome[]; maquinas: Nome[]; operadores: Nome[]; tecnicos: Nome[] }
type Texto = 'producerName' | 'cpf' | 'phone' | 'settlementName' | 'locationName' | 'demandTypeName' | 'statusLabel' | 'priorityLabel' | 'machineryName' | 'operatorName' | 'technicianName' | 'damIssued' | 'damPaid' | 'notes' | 'workedArea' | 'limestoneQuantity' | 'inputQuantity' | 'scheduledDate' | 'registeredDate' | 'completedDate';
/** `n` é o número da linha no Excel. As datas já vêm como AAAA-MM-DD quando são válidas; senão, o texto como estava. */
export type Linha = { n: number } & Record<Texto, string>;
const DATAS = ['scheduledDate', 'registeredDate', 'completedDate'], ISO = /^\d{4}-\d{2}-\d{2}$/;

const doDia = (a: number, m: number, d: number) => { const x = new Date(Date.UTC(a, m - 1, d)); return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : null; };
/** Número de série do Excel ou texto. Sem passar por fuso; 31/02 não vira 03/03. O minuto a mais é porque alguns programas gravam a meia-noite com segundos a menos. */
export function lerDia(v: unknown, de1904 = false): string {
  if (typeof v === 'number' && v > 100) return new Date(Math.floor(v + 1 / 1440 + (de1904 ? 1462 : 0) - 25569) * 86400000).toISOString().slice(0, 10);
  const t = String(v ?? '').trim(), b = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t), i = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  return (b && doDia(+b[3], +b[2], +b[1])) || (i && doDia(+i[1], +i[2], +i[3])) || t;
}
export const diaBr = (d: string) => (ISO.test(d) ? d.split('-').reverse().join('/') : d);
/** "1.234,5", "1234,5" e "1234.5". `null` quando não é número. */
export function lerNumero(t: string): number | null {
  const s = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return /^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null;
}
/** O Excel come o zero da frente quando o CPF está como número. */
const lerDocumento = (t: string) => { const d = onlyDigits(t); return d.length === 9 || d.length === 10 ? d.padStart(11, '0') : d; };

export async function lerPlanilha(arquivo: ArrayBuffer): Promise<Linha[]> {
  const X = await import('xlsx');
  let wb; try { wb = X.read(arquivo, { type: 'array' }); } catch { throw new Error('Não foi possível abrir este arquivo. Confira se é uma planilha do Excel.'); }
  const aba = wb.Sheets[wb.SheetNames.includes('Atendimentos') ? 'Atendimentos' : wb.SheetNames[0]], de1904 = !!wb.Workbook?.WBProps?.date1904;
  const tudo: unknown[][] = aba ? X.utils.sheet_to_json(aba, { header: 1, defval: null, raw: true, blankrows: true }) : [];
  // Se a planilha começa abaixo da linha 1, o número da linha continua o do Excel.
  const antes = aba?.['!ref'] ? X.utils.decode_range(aba['!ref']).s.r : 0;
  const topo = tudo.slice(0, 12).findIndex((l) => l?.some((c) => norm(String(c ?? '')) === 'produtor'));
  if (topo < 0) throw new Error('Não achei a coluna "Produtor". Use o modelo, sem mudar os títulos das colunas.');
  const onde = new Map<string, number>(); tudo[topo].forEach((c, i) => { const d = COLUMN_DEFS.find((x) => norm(x.header) === norm(String(c ?? ''))); if (d && !onde.has(d.field)) onde.set(d.field, i); });
  const falta = COLUMN_DEFS.filter((d) => d.required && !onde.has(d.field)).map((d) => `"${d.header}"`);
  if (falta.length) throw new Error(`Falta a coluna ${falta.join(' e ')}. Use o modelo, sem mudar os títulos das colunas.`);
  const linhas: Linha[] = [];
  tudo.slice(topo + 1).forEach((l, i) => {
    const linha = { n: antes + topo + 2 + i } as Linha;
    for (const { field } of COLUMN_DEFS) { const v = l?.[onde.get(field) ?? -1]; (linha as Record<string, unknown>)[field] = DATAS.includes(field) ? lerDia(v, de1904) : String(v ?? '').trim(); }
    if (COLUMN_DEFS.some(({ field }) => (linha as Record<string, unknown>)[field]) && !norm(linha.producerName).startsWith('exemplo')) linhas.push(linha);
  });
  if (!linhas.length) throw new Error('A planilha não tem nenhuma linha preenchida.');
  if (linhas.length > LIMITE) throw new Error(`A planilha tem ${linhas.length.toLocaleString('pt-BR')} linhas. Envie até ${LIMITE.toLocaleString('pt-BR')} por vez.`);
  return linhas;
}

/** O que o banco respondeu sobre uma linha. */
export interface Achado { n: number; id: string | null; nome: string | null; por: 'cpf' | 'nome' | 'varios' | null; ja: number }
export type Respostas = Record<string, string>;
export const FORA = '#fora', SEM = '#sem', ASSIM = '#assim', OUTRA = '#outra', AGENDADA = '#agendada';
/** erro: não entra sem resposta. aviso: entra, mas falta um dado. repetido: fica de fora se ninguém disser o contrário. */
export interface Duvida { chave: string; tipo: 'erro' | 'aviso' | 'repetido'; titulo: string; ajuda?: string; linhas: number[]; quem: string[]; opcoes?: { v: string; t: string }[]; lista?: Nome[]; campo?: 'data' | 'cpf'; resposta: string | null }
export type Estado = 'ok' | 'aviso' | 'erro' | 'fora';
export interface Pronta { linha: Linha; estado: Estado; novo: string | null; motivos: string[]; servico: string; assentamento: string; dia: string; envio: Record<string, unknown> | null }

const parecido = (a: string, b: string) => { // 0 a 1, pela distância de edição
  let d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const e = [i]; for (let j = 1; j <= b.length; j++) e[j] = Math.min(d[j] + 1, e[j - 1] + 1, d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); d = e; }
  return 1 - d[b.length] / Math.max(a.length, b.length, 1);
};
const nota = (a: string, b: string) => (a.length > 3 && b.length > 3 && (a.includes(b) || b.includes(a)) ? 0.95 : parecido(a, b));
type Busca = { certo?: Nome; sugestoes: Nome[]; quase: Nome | null };
const feitas = new WeakMap<Nome[], Map<string, Busca>>();
function procurar(texto: string, lista: Nome[]): Busca {
  const t = norm(texto), guardadas = feitas.get(lista) ?? new Map<string, Busca>(), pronta = guardadas.get(t);
  if (pronta) return pronta;
  const nova = comparar(t, lista); guardadas.set(t, nova); feitas.set(lista, guardadas); return nova;
}
function comparar(t: string, lista: Nome[]): Busca {
  const certo = lista.find((x) => norm(x.name) === t);
  if (certo) return { certo, sugestoes: [], quase: null };
  const s = lista.filter((x) => x.ativo !== false).map((x) => ({ x, n: nota(t, norm(x.name)) })).filter((x) => x.n >= 0.5).sort((a, b) => b.n - a.n), dentro = s.filter((x) => x.n === 0.95);
  return { sugestoes: s.slice(0, 3).map((x) => x.x), quase: dentro.length === 1 ? dentro[0].x : null };
}

const SITUACOES: Record<ServiceStatus, string> = { pending: 'Pendente', proximo: 'Próximo', in_progress: 'Em execução', completed: 'Finalizado' };
const NOMES = [['settlementName', 'assentamentos', 'O assentamento', 'Entrar sem assentamento'], ['machineryName', 'maquinas', 'A máquina', 'Entrar sem máquina'], ['operatorName', 'operadores', 'O operador', 'Entrar sem operador'], ['technicianName', 'tecnicos', 'O responsável técnico', 'Entrar sem responsável']] as const;
const NUMEROS = [['workedArea', 'Área trabalhada'], ['limestoneQuantity', 'Calcário'], ['inputQuantity', 'Insumos']] as const;
const LIMPOS: Record<string, boolean> = { sim: true, s: true, '1': true, true: true, nao: false, n: false, '0': false, false: false };

/** O documento que vale na linha: o que a pessoa preencheu na tela ou o da planilha. Vazio quando não é válido. */
const documento = (l: Linha, r: Respostas) => { const d = lerDocumento(r[`cpf:${chaveNome(l)}`] ?? l.cpf); return isValidDocument(d) ? d : ''; };
/** Linhas do mesmo nome com CPFs diferentes são pessoas diferentes. */
const chaveNome = (l: Linha) => `${norm(l.producerName)}|${onlyDigits(l.cpf)}`;
const servicoDe = (l: Linha, r: Respostas, s: Listas) => { const c = procurar(l.demandTypeName, s.servicos), v = r[`demandTypeName:${norm(l.demandTypeName)}`] ?? (c.certo ?? (l.demandTypeName ? c.quase : null))?.id; return s.servicos.find((x) => x.id === v) ?? null; };
const dataDe = (l: Linha, campo: 'scheduledDate' | 'completedDate' | 'registeredDate', r: Respostas, hoje: string) => { const v = r[`${campo}:${l[campo]}`] ?? l[campo]; return dataBoa(v, campo, hoje) ? v : null; };
const dataBoa = (v: string, campo: string, hoje: string) => ISO.test(v) && v >= '2000-01-01' && v <= (campo === 'scheduledDate' ? `${+hoje.slice(0, 4) + 2}-12-31` : hoje);

/** O que o banco precisa para dizer quem já existe. Muda quando uma resposta muda o serviço, a data ou o CPF. */
export const paraConferir = (linhas: Linha[], r: Respostas, listas: Listas, hoje: string) => linhas.map((l) => ({ n: l.n, cpf: documento(l, r) || null, nome: l.producerName, servico: servicoDe(l, r, listas)?.id ?? null, dia: dataDe(l, 'scheduledDate', r, hoje) }));

export function resolver(linhas: Linha[], r: Respostas, listas: Listas, achados: Achado[], hoje: string): { duvidas: Duvida[]; prontas: Pronta[] } {
  const ds = new Map<string, Duvida>(), porN = new Map(achados.map((a) => [a.n, a])), vistos = new Map<string, number>();
  const prontas = linhas.map((l): Pronta => {
    const minhas: string[] = [], motivos: string[] = []; let fora = false;
    /** Junta a linha na dúvida e devolve a resposta que vale. */
    const duvida = (d: Omit<Duvida, 'linhas' | 'quem' | 'resposta'>, padrao: string | null = null) => {
      const x = ds.get(d.chave) ?? { ...d, linhas: [], quem: [], resposta: r[d.chave] ?? padrao };
      x.linhas.push(l.n); const nome = l.producerName || '(sem nome)'; if (!x.quem.includes(nome)) x.quem.push(nome);
      ds.set(d.chave, x); minhas.push(d.chave);
      if (x.resposta === FORA) fora = true;
      if (x.resposta === null || x.resposta === FORA || x.resposta === SEM) motivos.push(d.titulo);
      return x.resposta;
    };
    if (!l.producerName) duvida({ chave: 'semnome', tipo: 'erro', titulo: 'Falta o nome do produtor', ajuda: 'Fica de fora. Escreva o nome na planilha e envie de novo.' });

    const s = procurar(l.demandTypeName, listas.servicos); let servico: string | null = s.certo?.id ?? null;
    if (!servico) servico = duvida({ chave: `demandTypeName:${norm(l.demandTypeName)}`, tipo: 'erro', titulo: l.demandTypeName ? `O serviço "${l.demandTypeName}" não está no cadastro` : 'Falta o serviço', ajuda: 'Qual é o serviço certo?', opcoes: l.demandTypeName ? s.sugestoes.map((x) => ({ v: x.id, t: x.name })) : [], lista: listas.servicos.filter((x) => x.ativo !== false) }, l.demandTypeName ? s.quase?.id ?? null : null);
    let situacao: string | null = STATUS_MAP[norm(l.statusLabel)] ?? null;
    if (!situacao) situacao = duvida({ chave: `statusLabel:${norm(l.statusLabel)}`, tipo: 'erro', titulo: l.statusLabel ? `A situação "${l.statusLabel}" não existe` : 'Falta a situação', ajuda: 'Qual é a situação certa?', opcoes: Object.entries(SITUACOES).map(([v, t]) => ({ v, t })) });

    const data = (campo: 'scheduledDate' | 'completedDate' | 'registeredDate', nome: string) => {
      const v = l[campo]; if (dataBoa(v, campo, hoje)) return v;
      const res = duvida({ chave: `${campo}:${v}`, tipo: 'erro', campo: 'data', titulo: !v ? `Falta a data ${nome}` : ISO.test(v) && v > hoje ? `A data ${nome} ${diaBr(v)} ainda não chegou` : ISO.test(v) ? `O ano da data ${nome} parece errado: ${diaBr(v)}` : `A data ${nome} "${v}" não existe`, ajuda: 'Qual é a data certa?' });
      return res && dataBoa(res, campo, hoje) ? res : null;
    };
    const dia = data('scheduledDate', 'do agendamento'), cadastro = l.registeredDate ? data('registeredDate', 'do cadastro') : null;
    let finalizado: string | null = null;
    if (situacao === 'completed') {
      if (l.completedDate) finalizado = data('completedDate', 'em que terminou');
      else if (duvida({ chave: 'semfim', tipo: 'aviso', titulo: 'Finalizado sem o dia em que terminou', ajuda: 'Sem esse dia, o atendimento não aparece nas contas do mês.', opcoes: [{ v: AGENDADA, t: 'Usar a data agendada' }, { v: SEM, t: 'Entrar sem a data' }] }) === AGENDADA) finalizado = dia && dia <= hoje ? dia : null;
    }

    const ids: Record<string, string | null> = {};
    for (const [campo, lista, nome, sem] of NOMES) {
      if (!l[campo]) { ids[campo] = null; continue; }
      const c = procurar(l[campo], listas[lista]);
      const v = c.certo?.id ?? duvida({ chave: `${campo}:${norm(l[campo])}`, tipo: 'aviso', titulo: `${nome} "${l[campo]}" não está no cadastro`, ajuda: 'Qual é o certo?', opcoes: [...c.sugestoes.map((x) => ({ v: x.id, t: x.name })), { v: SEM, t: sem }], lista: listas[lista].filter((x) => x.ativo !== false) }, c.quase?.id ?? null);
      ids[campo] = v === SEM ? null : v;
    }
    const numeros = NUMEROS.map(([campo, nome]) => { const n = l[campo] ? lerNumero(l[campo]) : null; if (l[campo] && n === null) duvida({ chave: `${campo}:${l[campo]}`, tipo: 'aviso', titulo: `${nome}: "${l[campo]}" não é um número`, ajuda: 'Entra sem esse dado.', opcoes: [{ v: SEM, t: 'Entrar sem esse dado' }, { v: FORA, t: 'Deixar de fora' }] }); return n; });
    const [emitida, paga] = (['damIssued', 'damPaid'] as const).map((campo) => { const t = norm(l[campo]); if (!t) return false; if (t in LIMPOS) return LIMPOS[t]; return duvida({ chave: `${campo}:${t}`, tipo: 'aviso', titulo: `DAM ${campo === 'damPaid' ? 'paga' : 'emitida'}: não entendi "${l[campo]}"`, ajuda: 'Sem resposta, entra como Não.', opcoes: [{ v: 'sim', t: 'Sim' }, { v: 'nao', t: 'Não' }] }) === 'sim'; });

    // O produtor: só depois que o banco respondeu.
    const a = porN.get(l.n), doc = documento(l, r), pk = chaveNome(l); let produtor: string | null = null, novo: string | null = null;
    if (a && l.producerName) {
      if (a.por === 'cpf') {
        produtor = a.id;
        if (norm(a.nome) !== norm(l.producerName)) duvida({ chave: `mesma:${pk}`, tipo: 'erro', titulo: `Este CPF é de ${a.nome} no cadastro`, ajuda: `Na planilha está ${l.producerName}. É a mesma pessoa?`, opcoes: [{ v: 'sim', t: 'Sim, é a mesma' }, { v: FORA, t: 'Não, deixar de fora' }] }, nota(norm(a.nome), norm(l.producerName)) >= 0.6 ? 'sim' : null);
      } else if (a.por === 'nome' && !doc) produtor = a.id;
      else if (a.por === 'nome') {
        const v = duvida({ chave: `quem:${pk}`, tipo: 'erro', titulo: `${a.nome} já está no cadastro com outro CPF`, ajuda: 'É a mesma pessoa?', opcoes: [{ v: 'sim', t: 'Sim, usar o cadastro' }, { v: OUTRA, t: 'Não, cadastrar outra pessoa' }] });
        if (v === 'sim') produtor = a.id; else if (v === OUTRA) novo = doc;
      } else if (doc) novo = doc;
      if (((!a.por || a.por === 'varios') && !doc) || r[`cpf:${pk}`]) duvida({ chave: `cpf:${pk}`, tipo: 'erro', campo: 'cpf', titulo: a.por === 'varios' ? `Há mais de um cadastro com o nome ${l.producerName}` : onlyDigits(l.cpf) ? `O CPF de ${l.producerName} está errado` : `Falta o CPF de ${l.producerName}`, ajuda: a.por === 'varios' ? 'Escreva o CPF para eu saber quem é.' : 'Essa pessoa ainda não está no cadastro. Sem CPF, ela não pode ser criada.' });
    }
    const erro = () => minhas.some((c) => { const d = ds.get(c)!; return d.tipo === 'erro' && d.resposta === null; });

    // Repetido: na própria planilha ou já no sistema. Só entre linhas que poderiam entrar.
    let assim = false;
    if ((produtor || novo) && servico && dia && !fora && !erro()) {
      const k = `${produtor ?? novo}|${servico}|${dia}`, igual = vistos.get(k), titulos: string[] = [];
      if (igual) titulos.push(`igual:${igual}`); else vistos.set(k, l.n);
      if (produtor && a!.ja > 0) titulos.push('ja');
      for (const c of titulos) {
        const v = duvida({ chave: c, tipo: 'repetido', titulo: c === 'ja' ? 'Já estão no Siscampo' : `Repete a linha ${igual}`, ajuda: 'Mesmo produtor, mesmo serviço e mesma data.', opcoes: [{ v: FORA, t: 'Deixar de fora' }, { v: ASSIM, t: 'Entrar mesmo assim' }] }, FORA);
        if (v === ASSIM) assim = true;
      }
    }
    const pendente = erro(), aviso = minhas.some((c) => { const d = ds.get(c)!; return d.tipo === 'aviso' && d.resposta === null; });
    const estado: Estado = fora ? 'fora' : pendente || !(produtor || novo) || !servico || !dia ? 'erro' : aviso ? 'aviso' : 'ok';
    const entra = estado === 'ok' || estado === 'aviso', nomeDe = (lista: Nome[], id: string | null, t: string) => lista.find((x) => x.id === id)?.name ?? t;
    return {
      linha: l, estado, novo: entra ? novo : null, motivos, servico: nomeDe(listas.servicos, servico, l.demandTypeName), assentamento: nomeDe(listas.assentamentos, ids.settlementName, ''), dia: dia ?? l.scheduledDate,
      envio: entra ? { n: l.n, produtor, nome: l.producerName, cpf: novo, telefone: onlyDigits(l.phone).slice(0, 15), servico, assentamento: ids.settlementName, localidade: l.locationName || null, dia, situacao, prioridade: (PRIORITY_MAP[norm(l.priorityLabel)] as ServicePriority) ?? null, area: numeros[0], calcario: numeros[1], insumos: numeros[2], maquina: ids.machineryName, operador: ids.operatorName, tecnico: ids.technicianName, dam_emitida: emitida, dam_paga: paga, nota: l.notes || null, cadastro, finalizado, mesmo_assim: assim } : null,
    };
  });
  const ordem = { erro: 0, aviso: 1, repetido: 2 };
  return { prontas, duvidas: [...ds.values()].sort((a, b) => ordem[a.tipo] - ordem[b.tipo] || a.linhas[0] - b.linhas[0]) };
}

/** As que ficaram de fora, no formato do modelo, com o motivo ao lado: dá para arrumar e enviar de novo. */
export async function baixarFora(prontas: Pronta[]) {
  const X = await import('xlsx'), fora = prontas.filter((p) => !p.envio);
  const ws = X.utils.aoa_to_sheet([[...COLUMN_DEFS.map((d) => d.header), 'Por que ficou de fora'], ...fora.map((p) => [...COLUMN_DEFS.map((d) => { const v = String((p.linha as Record<string, unknown>)[d.field] ?? ''); return DATAS.includes(d.field) ? diaBr(v) : v; }), p.motivos.join('; ')])]);
  ws['!cols'] = [...COLUMN_DEFS.map((d) => ({ wch: d.width })), { wch: 60 }];
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Atendimentos'); X.writeFile(wb, 'atendimentos_que_ficaram_de_fora.xlsx');
}
