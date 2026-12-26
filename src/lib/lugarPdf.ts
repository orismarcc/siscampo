/** Relatório de um assentamento: números, serviços, quem espera e quem ainda não foi atendido. */
import type jsPDF from 'jspdf';
import { inteiro } from '@/lib/analises';
import { falta, type Lugar, type QuemFalta } from '@/lib/assentamentos';
import { dataCurta } from '@/lib/dams';
import { AMBER, BLUE, GREEN } from '@/lib/executiveReportPdf';
import { CINZA, curto, folha, imagem } from '@/lib/pessoaPdf';

export function pdfDoLugar(l: Lugar, faltam: QuemFalta[], pedidos: any[], img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const f = folha('Relatório do assentamento', [l.nome, l.operadores.length ? `Quem atende: ${l.operadores.join(', ')}` : 'Sem operador', l.glebas.length ? `Glebas: ${l.glebas.join(', ')}` : ''].filter(Boolean), img, hoje);
  f.quadros([['Produtores', l.produtores, CINZA], ['Já atendidos', l.atendidos, GREEN], ['Falta atender', falta(l), AMBER], ['Pedidos esperando', l.esperando, AMBER], ['Serviços feitos', l.feitos, BLUE], ['Entregas', l.entregas, BLUE]]);
  f.tabela('Por serviço', ['Serviço', 'Feitos', 'Esperando'], l.tipos.map((t) => [t.nome, inteiro(t.feitos), inteiro(t.esperando)]), [1, 2]);
  f.tabela(`Pedidos esperando (${inteiro(pedidos.length)})`, ['Pedido em', 'Produtor', 'Serviço'], pedidos.map((s) => [dataCurta(s.scheduled_date), s.producers?.name ?? '-', s.demand_types?.name ?? '-']), []);
  f.tabela(`Quem falta atender (${inteiro(faltam.length)})`, ['Produtor', 'Telefone', ...(l.glebas.length ? ['Gleba'] : []), 'Pediu em', 'Recebeu entrega'],
    faltam.map((p) => [p.nome, p.telefone ?? '-', ...(l.glebas.length ? [p.gleba ?? '-'] : []), p.pedido ? dataCurta(p.pedido) : 'Ainda não pediu', p.entrega ? 'Sim' : 'Não']), []);
  return f.fim();
}
export const baixarPdfDoLugar = async (l: Lugar, faltam: QuemFalta[], pedidos: any[]) => { pdfDoLugar(l, faltam, pedidos, await imagem()).save(`assentamento-${curto(l.nome)}.pdf`); };
