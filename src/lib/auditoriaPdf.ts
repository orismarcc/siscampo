/** Relatório da Auditoria: o que está na tela, com os mesmos filtros. */
import type jsPDF from 'jspdf';
import { inteiro } from '@/lib/analises';
import { camposVisiveis, frase, nomeDoCampo, nomeDoModulo, tituloDaMudanca, troca, type ParteDoDiario } from '@/lib/auditoria';
import { BLUE } from '@/lib/executiveReportPdf';
import { CINZA, folha, imagem } from '@/lib/pessoaPdf';

export const LIMITE_DO_RELATORIO = 1000;
export function pdfDaAuditoria(d: ParteDoDiario, filtro: string[], img?: HTMLImageElement, hoje = new Date()): jsPDF {
  const f = folha('Relatório da auditoria', filtro, img, hoje), pessoas = new Set(d.linhas.map((m) => m.quem).filter(Boolean)).size, corta = d.total > d.linhas.length;
  f.quadros([['Mudanças', d.total, CINZA], [corta ? 'Neste papel' : 'Pessoas', corta ? d.linhas.length : pessoas, BLUE]]);
  // As fontes do PDF não têm a seta: "de" e "para" por extenso.
  f.tabela(corta ? `As ${inteiro(d.linhas.length)} mais novas de ${inteiro(d.total)}` : `Lista completa (${inteiro(d.total)})`, ['Quando', 'Quem', 'O que fez', 'O que mudou'], d.linhas.map((m) => {
    const x = frase(m, tituloDaMudanca(m, d.nomes), d.nomes);
    return [new Date(m.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), x.quem, `${x.acao[0].toUpperCase()}${x.acao.slice(1)} ${x.alvo}`.trim() + `\n${nomeDoModulo(m.tabela)}`,
      m.acao !== 'UPDATE' ? '-' : camposVisiveis(m.campos).map((c) => { const t = troca(c, m.antes[c], m.depois[c], d.nomes); return `${nomeDoCampo(c)}: de "${t.antes}" para "${t.depois}"`; }).join('\n')];
  }), []);
  return f.fim();
}
export const baixarPdfDaAuditoria = async (d: ParteDoDiario, filtro: string[]) => { pdfDaAuditoria(d, filtro, await imagem()).save('auditoria.pdf'); };
