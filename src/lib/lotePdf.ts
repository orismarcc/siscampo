import type { jsPDF } from 'jspdf';
import { inteiro } from '@/lib/analises';
import { dataCurta } from '@/lib/dams';
import { comNome, oQue, quantos, type ItemEntrega, type Lote } from '@/lib/entregas';
import { CINZA, curto, folha, imagem } from '@/lib/pessoaPdf';

/** A lista do lote para levar a campo: por assentamento, com espaço para quem ainda vai receber assinar. */
export function pdfDoLote(l: Lote, itens: ItemEntrega[], img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const f = folha('Lista de entregas', [l.nome, `${comNome(l.inicial, l.unidade, l.tipo)} no lote`, l.fornecedor ? `Fornecedor: ${l.fornecedor}` : ''].filter(Boolean), img, hoje);
  const faltam = itens.filter((x) => !x.feita).length;
  f.quadros([['Já receberam', itens.length - faltam, CINZA], ['Faltam receber', faltam, CINZA], ['Assentamentos', new Set(itens.map((x) => x.lugar_id)).size, CINZA]]);
  const lugares = [...new Set(itens.map((x) => x.lugar ?? 'Sem assentamento'))];
  for (const nome of lugares) {
    const x = itens.filter((i) => (i.lugar ?? 'Sem assentamento') === nome), assina = x.some((i) => !i.feita);
    f.tabela(`${nome} (${inteiro(x.length)})`, ['Produtor', `Quantidade (${oQue(l.unidade, l.tipo)})`, 'Situação', ...(assina ? ['Assinatura'] : [])],
      x.map((i) => [i.produtor, quantos(i.q), i.feita ? `Entregue em ${dataCurta(i.dia)}` : i.marcada ? `Marcada para ${dataCurta(i.marcada)}` : 'Falta entregar', ...(assina ? [i.feita ? '' : ' '.repeat(50)] : [])]), [1]);
  }
  return f.fim();
}
export const baixarPdfDoLote = async (l: Lote, itens: ItemEntrega[]) => { pdfDoLote(l, itens, await imagem()).save(`lote-${curto(l.nome)}.pdf`); };
