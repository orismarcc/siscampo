/** Extrato das DAMs em PDF: o que entrou e o que foi devolvido em um mês ou no ano. O posto fica de fora. */
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from '@/assets/logo-transparent.png';
import type { ItemDam } from '@/hooks/useDams';
import { dataCurta, dinheiro } from '@/lib/dams';

const soma = (l: ItemDam[]) => l.reduce((t, i) => t + (Number(i.valor) || 0), 0);
const porDia = (l: ItemDam[]) => [...l].sort((a, b) => (a.dia ?? '').localeCompare(b.dia ?? ''));

export function montarExtrato(periodo: string, pagos: ItemDam[], devolvidos: ItemDam[], imagem?: HTMLImageElement, agora = new Date()): jsPDF {
  const doc = new jsPDF(), W = doc.internal.pageSize.getWidth(), M = 14;
  if (imagem?.naturalWidth) doc.addImage(imagem, 'PNG', M, 8, 48, 48 * (imagem.naturalHeight / imagem.naturalWidth), undefined, 'FAST');
  doc.setFont('helvetica', 'bold').setFontSize(15).setTextColor(45, 90, 39).text('Extrato das DAMs', W - M, 15, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(10).setTextColor(70).text(periodo, W - M, 21, { align: 'right' });
  doc.setFontSize(8).setTextColor(120).text(`Gerado em ${agora.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`, W - M, 26, { align: 'right' });

  const entrou = soma(pagos), saiu = soma(devolvidos);
  autoTable(doc, {
    startY: 34, margin: { left: M, right: M }, theme: 'plain', styles: { fontSize: 11, cellPadding: 1.5 }, columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    body: [[`Pago (${pagos.length})`, dinheiro(entrou)], [`Devolvido (${devolvidos.length})`, dinheiro(saiu)], ['Recebido', dinheiro(entrou - saiu)]],
  });
  const tabela = (titulo: string, itens: ItemDam[], total: number) => {
    if (!itens.length) return;
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY + 8, margin: { left: M, right: M, bottom: 16 }, theme: 'striped', styles: { fontSize: 9, cellPadding: 1.8 },
      headStyles: { fillColor: [45, 90, 39] }, footStyles: { fillColor: [230, 240, 226], textColor: 20 }, showFoot: 'lastPage',
      columnStyles: { 0: { cellWidth: 22 }, 4: { halign: 'right', cellWidth: 28 } },
      head: [[{ content: titulo, colSpan: 5 }], ['Data', 'Produtor', 'Serviço', 'Lugar', { content: 'Valor', styles: { halign: 'right' } }]],
      body: porDia(itens).map((i) => [dataCurta(i.dia), i.produtor ?? '', i.tipo ?? '', i.lugar ?? '', i.valor ? dinheiro(i.valor) : 'Sem valor']),
      foot: [['', '', '', 'Total', { content: dinheiro(total), styles: { halign: 'right' } }]],
    });
  };
  tabela('Quem pagou', pagos, entrou);
  tabela('Devolvidos ao produtor', devolvidos, saiu);
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) doc.setPage(p).setFontSize(8).setTextColor(120).text(`Página ${p} de ${paginas}`, W - M, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
  return doc;
}

export async function baixarExtrato(periodo: string, arquivo: string, pagos: ItemDam[], devolvidos: ItemDam[]): Promise<void> {
  const imagem = await new Promise<HTMLImageElement | undefined>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(undefined); i.src = logo; });
  montarExtrato(periodo, pagos, devolvidos, imagem).save(`${arquivo}.pdf`);
}
