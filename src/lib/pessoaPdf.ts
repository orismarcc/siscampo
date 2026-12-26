/** Relatório dos atendimentos ligados a uma pessoa (indicações ou responsável técnico) e o resumo de quem indica. */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from '@/assets/logo-transparent.png';
import { AMBER, BLUE, GREEN, drawKpis, sectionTitle, type RGB } from '@/lib/executiveReportPdf';
import { inteiro } from '@/lib/analises';
import { indicacoes, somaIndicacoes, type Pessoa } from '@/lib/colaboradores';

export const CINZA: RGB = [90, 100, 112];
const M = 14, NOMES: Record<string, string> = { completed: 'Finalizado', in_progress: 'Em execução', proximo: 'Próximo', pending: 'Esperando', cancelled: 'Cancelado' };
const dia = (v?: string | null) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '-');

/** A folha com o cabeçalho da Secretaria, os quadros e as tabelas dos relatórios. */
export function folha(titulo: string, linhas: string[], img: HTMLImageElement | undefined, hoje: Date) {
  const doc = new jsPDF(), W = doc.internal.pageSize.getWidth(), lh = img ? 52 * (img.naturalHeight / img.naturalWidth) : 14;
  if (img) doc.addImage(img, 'PNG', M, 6, 52, lh, undefined, 'FAST');
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(...GREEN).text(titulo, W - M, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(70);
  const sub = linhas.flatMap((l) => doc.splitTextToSize(l, 110) as string[]);
  doc.text(sub, W - M, 19, { align: 'right' });
  doc.setFontSize(7.5).setTextColor(110).text(`Gerado em ${hoje.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, W - M, 20 + sub.length * 4, { align: 'right' });
  let y = Math.max(lh + 10, 24 + sub.length * 4);
  doc.setDrawColor(200).setLineWidth(0.3).line(M, y, W - M, y); y += 8;
  return {
    doc,
    quadros(l: [string, number, RGB][]) { y = sectionTitle(doc, M, y, 'Resumo'); y = drawKpis(doc, M, y + 1, W - M * 2, l.map(([label, v, color]) => ({ label, value: inteiro(v), color }))) + 8; },
    tabela(nome: string, head: string[], body: string[][], numeros: number[]) {
      if (!body.length) return;
      if (y > 256) { doc.addPage(); y = 16; }
      y = sectionTitle(doc, M, y, nome);
      autoTable(doc, { startY: y, head: [head], body, styles: { fontSize: 8.5, cellPadding: 2 }, headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [245, 250, 245] }, margin: { left: M, right: M, bottom: 14 }, rowPageBreak: 'avoid',
        didParseCell: (c: any) => { if (numeros.includes(c.column.index)) c.cell.styles.halign = 'right'; } });
      y = (doc as any).lastAutoTable.finalY + 9;
    },
    fim() {
      const n = doc.getNumberOfPages();
      for (let i = 1; i <= n; i++) doc.setPage(i).setFont('helvetica', 'normal').setFontSize(7).setTextColor(120).text(`Secretaria de Agricultura de Confresa/MT · Página ${i} de ${n}`, W / 2, doc.internal.pageSize.getHeight() - 6, { align: 'center' });
      return doc;
    },
  };
}

/** Quantos de cada situação. O total bate com a lista que sai no mesmo papel. */
export function contar(l: any[]) {
  const n = (...s: string[]) => l.filter((x) => s.includes(x.status)).length;
  return { total: l.length, feitos: n('completed'), execucao: n('in_progress'), esperando: n('pending', 'proximo'), cancelados: n('cancelled') };
}
const quadrosDe = (c: ReturnType<typeof contar>, nome: string): [string, number, RGB][] => [[nome, c.total, CINZA], ['Finalizados', c.feitos, GREEN], ['Em execução', c.execucao, BLUE], ['Esperando', c.esperando, AMBER], ['Cancelados', c.cancelados, CINZA]];

export function pdfDaPessoa(p: Pessoa, servicos: any[], ano: number | null, img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const indica = p.grupo === 'indica', l = ano ? servicos.filter((s) => String(s.created_at ?? s.scheduled_date).startsWith(String(ano))) : servicos;
  const f = folha(indica ? 'Relatório de indicações' : 'Relatório do responsável técnico', [p.nome, p.funcao, ano ? `Pedidos feitos em ${ano}` : 'Desde o começo'].filter(Boolean), img, hoje);
  f.quadros(quadrosDe(contar(l), indica ? 'Indicações' : 'Atendimentos'));
  const grupo = (de: (s: any) => string) => {
    const m = new Map<string, any[]>(); l.forEach((s) => { const k = de(s); m.set(k, [...(m.get(k) ?? []), s]); });
    return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'pt-BR')).map(([k, x]) => { const c = contar(x); return [k, ...[c.total, c.feitos, c.execucao, c.esperando, c.cancelados].map(inteiro)]; });
  };
  const col = ['Total', 'Finalizados', 'Em execução', 'Esperando', 'Cancelados'], num = [1, 2, 3, 4, 5];
  f.tabela('Por serviço', ['Serviço', ...col], grupo((s) => s.demand_types?.name ?? 'Sem serviço'), num);
  f.tabela('Por assentamento', ['Assentamento', ...col], grupo((s) => s.settlements?.name ?? 'Sem assentamento'), num);
  f.tabela(`Lista completa (${inteiro(l.length)})`, ['Pedido em', 'Produtor', 'Serviço', 'Assentamento', 'Situação', 'Finalizado em'],
    l.map((s) => [dia(s.scheduled_date), s.producers?.name ?? '-', s.demand_types?.name ?? '-', s.settlements?.name ?? '-', NOMES[s.status] ?? s.status, s.status === 'completed' ? dia(s.completed_at) : '-']), []);
  return f.fim();
}

export function pdfDasIndicacoes(pessoas: Pessoa[], img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const f = folha('Indicações de atendimentos', ['Todos os nomes, desde o começo'], img, hoje);
  f.quadros(quadrosDe(somaIndicacoes(pessoas), 'Indicações'));
  const l = [...pessoas].sort((a, b) => indicacoes(b.numeros) - indicacoes(a.numeros) || a.nome.localeCompare(b.nome, 'pt-BR'));
  f.tabela('Por pessoa', ['Nome', 'Função', 'Total', 'Finalizados', 'Em execução', 'Esperando', 'Cancelados'], l.map((p) => [p.nome, p.funcao, ...[indicacoes(p.numeros), p.numeros?.feitos ?? 0, p.numeros?.execucao ?? 0, p.numeros?.esperando ?? 0, p.numeros?.cancelados ?? 0].map(inteiro)]), [2, 3, 4, 5, 6]);
  return f.fim();
}

export const imagem = () => new Promise<HTMLImageElement | undefined>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(undefined); i.src = logo; });
export const curto = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
export const baixarPdfDaPessoa = async (p: Pessoa, servicos: any[], ano: number | null) => { pdfDaPessoa(p, servicos, ano, await imagem()).save(`${p.grupo === 'indica' ? 'indicacoes' : 'atendimentos'}-${curto(p.nome)}${ano ? `-${ano}` : ''}.pdf`); };
export const baixarPdfDasIndicacoes = async (l: Pessoa[]) => { pdfDasIndicacoes(l, await imagem()).save('indicacoes.pdf'); };
