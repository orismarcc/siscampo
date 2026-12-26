import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buscarAtendimentos } from '@/hooks/useAtendimentosPagina';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { MEDIDAS, comUnidade, entregasValem, filtrar, filtrarEntregues, inteiro, linkAtendimentos, produtores, soma, type Base, type DadosAnalises, type Dimensao, type Filtro, type Medida } from '@/lib/analises';
import type { Modelo } from '@/lib/analisesPdf';
import { Linha } from './Detalhes';
import { Janela } from './Janela';

const MODELOS: [Modelo, string, string][] = [
  ['resumo', 'Resumo com gráficos', 'Os números e gráficos da tela'], ['lugares', 'Uma parte para cada assentamento', 'O resumo e, depois, o que foi feito em cada lugar'], ['lista', 'Lista completa dos atendimentos', 'O resumo e a lista com produtor, serviço, dia e quem fez'],
];

/** Busca os atendimentos com o mesmo endereço que a tela usa, para a lista bater com os números. */
async function buscarLista(ano: number, filtro: Filtro) {
  const q = new URLSearchParams(linkAtendimentos(ano, filtro).split('?')[1]), g = (k: string) => q.get(k) ?? '';
  const { data, error } = await (supabase as any).rpc('atendimentos_pagina', { _aba: 'archived', _ordem: 'completed_asc', _limite: null, _pular: 0,
    _filtros: { ano: g('ano'), mes: g('mes'), categoria: g('category'), tipo: g('tipo'), assentamento: g('assentamento'), operador: g('operador'), fuso: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  if (error) throw error;
  const { servicos, produtores: ps } = await buscarAtendimentos(data.ids), nome = new Map(ps.map((p: any) => [p.id, p.name]));
  return servicos.map((s: any) => ({
    produtor: nome.get(s.producer_id) ?? s.producers?.name ?? 'Sem nome', servico: s.demand_types?.name ?? '-', lugar: s.settlements?.name ?? '-', quem: s.operador?.name ?? s.responsible_technicians?.name ?? '-',
    horas: Number(s.worked_hours) || 0, area: Number(s.worked_area) || 0, dia: new Date(s.completed_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }),
  }));
}

export function Relatorio({ aberta, fechar, de, base, dados, ano, filtro, medida, dividir, filtros }: {
  aberta: boolean; fechar: () => void; de?: HTMLElement | null; base: Base; dados: DadosAnalises; ano: number; filtro: Filtro; medida: Medida; dividir: Dimensao; filtros: { chave: string; nome: string }[];
}) {
  const { toast } = useToast();
  const [modelo, setModelo] = useState<Modelo>('resumo'), [gerando, setGerando] = useState(false);
  const a = filtrar(base.feitos, ano, filtro), e = entregasValem(filtro) ? filtrarEntregues(base.entregues, ano, filtro) : [], vazio = !a.length && !e.length;
  const gerar = async () => {
    setGerando(true);
    try {
      const [{ baixarPdf }, lista] = await Promise.all([import('@/lib/analisesPdf'), modelo === 'lista' && a.length ? buscarLista(ano, filtro) : undefined]);
      await baixarPdf({ base, dados, ano, filtro, medida, dividir, modelo, lista, descricao: filtros.map((f) => f.nome).join(', ') });
      fechar();
    } catch {
      toast({ title: 'O relatório não saiu', description: 'Confira a internet e toque em "Gerar PDF" de novo.', variant: 'destructive' });
    } finally { setGerando(false); }
  };
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo="Relatório" pe={<Button className="text-base" disabled={gerando || vazio} onClick={gerar}>{gerando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{gerando ? 'Gerando' : 'Gerar PDF'}</Button>}>
      <p>O PDF sai com o que está escolhido na tela.</p>
      <dl className="mt-2">
        <Linha nome="Ano">{ano}</Linha>
        <Linha nome="Filtros"><span className="whitespace-normal">{filtros.map((f) => f.nome).join(', ') || 'nenhum'}</span></Linha>
        <Linha nome="Mostrar">{MEDIDAS[medida].nome}</Linha>
        <Linha nome="Serviços feitos">{inteiro(a.length)}</Linha>
        {medida !== 'n' && <Linha nome={`${MEDIDAS[medida].nome} no total`}>{comUnidade(soma(a, medida), medida)}</Linha>}
        {e.length > 0 && <Linha nome="Produtores com entregas">{inteiro(produtores(e))}</Linha>}
      </dl>
      {vazio && <p className="mt-3 font-semibold">Não há nada para colocar no relatório com esses filtros.</p>}
      <fieldset className="mt-5 grid gap-2">
        <legend className="mb-2 text-[17px] font-bold">Modelo</legend>
        {MODELOS.map(([id, nome, explica]) => (
          <label key={id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-4 py-2 transition-colors has-[:checked]:border-primary has-[:checked]:bg-primary/5">
            <input type="radio" name="modelo" value={id} checked={modelo === id} onChange={() => setModelo(id)} className="h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
            <span><span className="block font-semibold">{nome}</span><span className="block text-sm text-foreground/70">{explica}</span></span>
          </label>
        ))}
      </fieldset>
    </Janela>
  );
}
