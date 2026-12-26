/** Relatório da tela Análises: sai com o ano, os filtros e as escolhas que estão na tela. */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from '@/assets/logo-transparent.png';
import { AMBER, BLUE, GREEN, drawBarChart, drawKpis, sectionTitle, type Kpi, type RGB } from '@/lib/executiveReportPdf';
import {
  CALCARIO, MEDIDAS, ateHoje, comUnidade, comparar, contaEntregas, entregasValem, filtrar, filtrarEntregues, inteiro, manchete, porMes, produtores, quantia, quemFez, ranking, soma, tempoParado, diasParados, tom, umaCasa,
  type Base, type DadosAnalises, type Dimensao, type Feito, type Filtro, type Medida,
} from '@/lib/analises';
import { MESES } from '@/lib/painel';

export type Modelo = 'resumo' | 'lugares' | 'lista';
export interface PedidoDeRelatorio {
  base: Base; dados: DadosAnalises; ano: number; filtro: Filtro; medida: Medida; dividir: Dimensao; modelo: Modelo;
  /** Filtros por extenso, já com os nomes. */
  descricao: string;
  /** Só na lista completa: os atendimentos, na ordem em que foram feitos. */
  lista?: { produtor: string; servico: string; lugar: string; quem: string; horas: number; area: number; dia: string }[];
}
const TONS: RGB[] = [[214, 233, 210], [176, 211, 169], [134, 185, 124], [62, 126, 52], [33, 72, 30]];
const M = 14;

export function montarPdf(p: PedidoDeRelatorio, img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const { base, ano, filtro, medida } = p, doc = new jsPDF(), W = doc.internal.pageSize.getWidth(), cw = W - M * 2;
  const a = filtrar(base.feitos, ano, filtro), antesTudo = filtrar(base.feitos, ano - 1, filtro), b = ateHoje(antesTudo, ano, hoje), temAntes = antesTudo.length > 0;
  const v = (x: Feito) => x[medida], nomeMed = MEDIDAS[medida].nome, antesTxt = `${ano - 1}${ano === hoje.getFullYear() ? ' até esta data' : ''}`;
  let y = 0;
  const cabe = (h: number) => { if (y + h > 282) { doc.addPage(); y = 16; } };
  const tabela = (titulo: string, head: string[], body: string[][], extra: Record<string, unknown> = {}) => {
    if (!body.length) return;
    cabe(26); y = sectionTitle(doc, M, y, titulo);
    autoTable(doc, { startY: y, head: [head], body, styles: { fontSize: 8.5, cellPadding: 2 }, headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [245, 250, 245] }, margin: { left: M, right: M, bottom: 14 },
      // Números à direita, também no título da coluna.
      didParseCell: (c: any) => { if (c.column.index > 0) c.cell.styles.halign = 'right'; }, ...extra });
    y = (doc as any).lastAutoTable.finalY + 9;
  };

  // Cabeçalho
  const lw = 52, lh = img ? lw * (img.naturalHeight / img.naturalWidth) : 14;
  if (img) doc.addImage(img, 'PNG', M, 6, lw, lh, undefined, 'FAST');
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...GREEN).text(`Análises de ${ano}`, W - M, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70);
  const sub = doc.splitTextToSize(p.descricao || 'Todos os serviços, lugares e meses', 110) as string[];
  doc.text(sub, W - M, 19, { align: 'right' });
  doc.setFontSize(7.5).setTextColor(110).text(`Gerado em ${hoje.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, W - M, 20 + sub.length * 4, { align: 'right' });
  y = Math.max(lh + 10, 24 + sub.length * 4);
  doc.setDrawColor(200).setLineWidth(0.3).line(M, y, W - M, y); y += 8;

  // Resumo
  const ent = entregasValem(filtro) ? filtrarEntregues(base.entregues, ano, filtro) : [], cal = a.filter((x) => x.categoria === CALCARIO);
  const kpis: Kpi[] = [{ label: 'Serviços feitos', value: inteiro(a.length), color: GREEN }, { label: 'Produtores nesses serviços', value: inteiro(produtores(a)), color: AMBER }];
  (['h', 'ha', 'l'] as const).forEach((m) => { const s = soma(a, m); if (s) kpis.push({ label: { h: 'Horas de máquina', ha: 'Hectares na grade', l: 'Diesel' }[m], value: comUnidade(s, m), color: m === 'l' ? BLUE : AMBER }); });
  if (cal.length) kpis.push({ label: `Calcário: ${inteiro(produtores(cal))} produtores`, value: `${quantia(soma(cal, 't'), 't')} t`, color: GREEN });
  if (ent.length) kpis.push({ label: 'Produtores com entregas', value: inteiro(produtores(ent)), color: BLUE }, { label: `Itens em ${inteiro(contaEntregas(ent))} entregas`, value: inteiro(ent.reduce((t, x) => t + x.q, 0)), color: BLUE });
  y = sectionTitle(doc, M, y, 'Resumo'); y = drawKpis(doc, M, y + 1, cw, kpis) + 8;

  const mensal = porMes(a, v), tipos = ranking(a, temAntes ? b : null, (x) => x.tipo, v, base.nomes.tipo);
  const meses = () => {
    if (filtro.mes !== undefined || !soma(a, medida)) return;
    cabe(76); y = sectionTitle(doc, M, y, manchete(mensal.map((valor, m) => ({ nome: MESES[m], valor })), medida, true));
    doc.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(70).text(`${nomeMed} por mês. ${temAntes ? comparar(soma(a, medida), soma(b, medida), ano, medida, hoje) : ''}`, M, y + 1); y += 5;
    const series = [{ name: String(ano), color: GREEN, data: mensal.map(Math.round) }, ...(temAntes ? [{ name: String(ano - 1), color: [168, 200, 160] as RGB, data: porMes(antesTudo, v).map(Math.round) }] : [])];
    drawBarChart(doc, { x: M + 8, y: y + 2, w: cw - 10, h: 44 }, MESES.map((m) => m[0].toUpperCase() + m.slice(1, 3)), series);
    y += 46 + (series.length > 1 ? 20 : 12);
  };
  const colAntes = temAntes ? [antesTxt] : [], valAntes = (x: { antes: number | null }) => (temAntes ? [comUnidade(x.antes ?? 0, medida)] : []);
  const servicos = () => filtro.tipo === undefined && tabela(medida === 'n' ? 'Quantos de cada serviço' : `${nomeMed} por serviço`, ['Serviço', String(ano), ...colAntes], tipos.map((x) => [x.nome, comUnidade(x.valor, medida), ...valAntes(x)]));
  if (p.dividir === 'tipo') { servicos(); meses(); } else { meses(); servicos(); }

  const lugares = ranking(a, temAntes ? b : null, (x) => x.lugar, v, base.nomes.lugar);
  if (filtro.lugar === undefined) tabela(`${nomeMed} por assentamento`, ['Assentamento', String(ano), ...colAntes, 'Produtores'], lugares.map((x) => [x.nome, comUnidade(x.valor, medida), ...valAntes(x), inteiro(produtores(a.filter((f) => f.lugar === x.id)))]));
  if (filtro.quem === undefined) tabela('Quem fez', ['Nome', 'Serviços', 'Dias de trabalho', 'Por dia'], quemFez(a, base.nomes.quem).map((q) => [q.nome, inteiro(q.servicos), q.id ? inteiro(q.dias) : '-', q.id ? umaCasa(q.porDia) : '-']));
  if (filtro.mes === undefined && lugares.some((l) => l.valor)) {
    const linhas = lugares.filter((l) => l.valor).map((l) => ({ nome: l.nome, m: porMes(a.filter((x) => x.lugar === l.id), v), t: l.valor })), maior = Math.max(...linhas.flatMap((l) => l.m));
    // O quadro inteiro na mesma página, quando couber.
    const altura = 20 + linhas.length * 6.2; if (altura < 260) cabe(altura);
    tabela(`Onde a máquina esteve em cada mês (${nomeMed.toLowerCase()})`, ['Assentamento', ...MESES.map((m) => m.slice(0, 3)), 'Total'], linhas.map((l) => [l.nome, ...l.m.map((n) => (n ? inteiro(n) : '')), inteiro(l.t)]), {
      styles: { fontSize: 7, cellPadding: 1.6, lineColor: 255, lineWidth: 0.4 }, alternateRowStyles: {}, columnStyles: { 0: { cellWidth: 42 } },
      didParseCell: (c: any) => {
        if (c.column.index > 0) c.cell.styles.halign = 'center';
        const n = c.section === 'body' && c.column.index > 0 && c.column.index < 13 ? linhas[c.row.index].m[c.column.index - 1] : 0;
        if (n) { const k = tom(n, maior); c.cell.styles.fillColor = TONS[k]; c.cell.styles.textColor = k > 2 ? 255 : 20; }
      },
    });
  }
  if (ent.length) tabela('Itens entregues', ['Item', 'Quantidade', 'Produtores'], ranking(ent, null, (x) => x.tipo, (x) => x.q, base.nomes.tipo).map((x) => [x.nome, inteiro(x.valor), inteiro(produtores(ent.filter((e) => e.tipo === x.id)))]));
  if (!p.descricao && p.dados.manutencoes.length) tabela('Máquinas paradas em manutenção', ['Máquina', 'O que foi feito', 'Tempo parada'], p.dados.manutencoes.map((m) => [m.maquina ?? 'Máquina', m.descricao ?? '', tempoParado(diasParados(m, hoje))]), { didParseCell: (c: any) => { if (c.column.index === 2) c.cell.styles.halign = 'right'; }, columnStyles: { 0: { cellWidth: 45 }, 2: { cellWidth: 28 } } });

  if (p.modelo === 'lugares') {
    const ids = new Set([...a.map((x) => x.lugar), ...ent.map((x) => x.lugar)]);
    [...ids].map((id) => ({ id, nome: base.nomes.lugar.get(id) ?? 'Sem nome' })).sort((x, z) => x.nome.localeCompare(z.nome, 'pt-BR')).forEach((l, i) => {
      const s = a.filter((x) => x.lugar === l.id), e = ent.filter((x) => x.lugar === l.id);
      if (!i) { doc.addPage(); y = 16; }
      const linha = (nome: string, q: Feito[]) => [nome, inteiro(q.length), inteiro(produtores(q)), ...(['h', 'ha', 'l'] as const).map((m) => { const t = soma(q, m); return t ? quantia(t, m) : '-'; }), soma(q, 't') ? quantia(soma(q, 't'), 't') : '-'];
      const porTipo = ranking(s, null, (x) => x.tipo, () => 1, base.nomes.tipo).map((t) => linha(t.nome, s.filter((x) => x.tipo === t.id)));
      if (porTipo.length > 1) porTipo.push(linha('Total', s));
      tabela(l.nome, ['Serviço', 'Feitos', 'Produtores', 'Horas', 'Hectares', 'Diesel (L)', 'Toneladas'], porTipo);
      if (e.length) tabela(`${l.nome}: entregas`, ['Item', 'Quantidade', 'Produtores'], ranking(e, null, (x) => x.tipo, (x) => x.q, base.nomes.tipo).map((x) => [x.nome, inteiro(x.valor), inteiro(produtores(e.filter((z) => z.tipo === x.id)))]));
    });
  }
  if (p.modelo === 'lista' && p.lista) {
    doc.addPage(); y = 16;
    tabela(`Lista dos atendimentos (${inteiro(p.lista.length)})`, ['Dia', 'Produtor', 'Serviço', 'Assentamento', 'Quem fez', 'Horas', 'Área'], p.lista.map((x) => [x.dia, x.produtor, x.servico, x.lugar, x.quem, x.horas ? quantia(x.horas, 'h') : '-', x.area ? `${quantia(x.area, 'ha')} ha` : '-']),
      { styles: { fontSize: 7.5, cellPadding: 1.7 }, columnStyles: { 0: { cellWidth: 17 } }, didParseCell: (c: any) => { if (c.column.index > 4) c.cell.styles.halign = 'right'; } });
  }
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) doc.setPage(i).setFont('helvetica', 'normal').setFontSize(7).setTextColor(120).text(`Secretaria de Agricultura de Confresa/MT · Página ${i} de ${n}`, W / 2, doc.internal.pageSize.getHeight() - 6, { align: 'center' });
  return doc;
}

export async function baixarPdf(p: PedidoDeRelatorio): Promise<void> {
  const img = await new Promise<HTMLImageElement | undefined>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(undefined); i.src = logo; });
  const curto = (t: string) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  montarPdf(p, img).save(`analises-${p.ano}${p.descricao ? `-${curto(p.descricao)}` : ''}.pdf`);
}
