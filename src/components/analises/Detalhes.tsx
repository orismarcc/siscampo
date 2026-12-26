import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { NumeroVivo } from '@/components/vivo';
import { useCadastradosNoLugar } from '@/hooks/useAnalises';
import {
  CALCARIO, INSUMOS, MEDIDAS, ateHoje, chaves, comUnidade, comparar, contaEntregas, diasParados, entregasPorMes, filtrar, filtrarEntregues, inteiro, linkAtendimentos, linkEntregas, porMes, produtores, quantia, ranking, soma, tempoParado,
  type Base, type DadosAnalises, type Filtro, type ItemDaLista, type Medida,
} from '@/lib/analises';
import { Colunas } from './Graficos';
import { Janela } from './Janela';

export function Linha({ nome, children }: { nome: ReactNode; children: ReactNode }) {
  return <div className="flex items-baseline gap-2 py-1"><dt className="min-w-0 break-words">{nome}</dt><span aria-hidden className="min-w-4 flex-1 border-b-2 border-dotted border-foreground/25" /><dd className="whitespace-nowrap font-bold tabular-nums">{children}</dd></div>;
}
export function Destaque({ numero, children }: { numero: string; children: ReactNode }) {
  return <div className="flex flex-wrap items-end gap-x-4 gap-y-1"><p className="text-[44px] font-bold leading-none tracking-tight text-primary"><NumeroVivo texto={numero} /></p><p className="min-w-0 flex-[1_1_200px]">{children}</p></div>;
}
const Titulo = ({ children }: { children: ReactNode }) => <h3 className="mb-1 mt-5 text-[17px] font-bold">{children}</h3>;
const POUCOS = 6;
function Grupo({ titulo, itens, medida = 'n' }: { titulo: string; itens: ItemDaLista[]; medida?: Medida }) {
  const l = itens.filter((x) => x.valor), resto = l.slice(POUCOS);
  if (!l.length) return null;
  return <div><Titulo>{titulo}</Titulo><dl>{l.slice(0, POUCOS).map((x) => <Linha key={x.id} nome={x.nome}>{comUnidade(x.valor, medida)}</Linha>)}
    {resto.length > 0 && <Linha nome={`Outros ${resto.length}`}>{comUnidade(resto.reduce((t, x) => t + x.valor, 0), medida)}</Linha>}</dl></div>;
}

interface Comum { aberta: boolean; fechar: () => void; de?: HTMLElement | null; base: Base; ano: number; filtro: Filtro }

/** Um mês, um lugar, um serviço, uma pessoa ou tudo isso junto. `extra` é o que foi tocado, somado aos filtros da tela. */
export function JanelaServicos({ aberta, fechar, de, base, ano, filtro, extra, medida, titulo, cadastrados, usar }: Comum & { extra: Filtro; medida: Medida; titulo: string; cadastrados?: number; usar?: () => void }) {
  const f = { ...filtro, ...extra }, a = filtrar(base.feitos, ano, f), antes = filtrar(base.feitos, ano - 1, f), b = ateHoje(antes, ano);
  const total = soma(a, medida), v = (x: (typeof a)[number]) => x[medida], so = (c: string) => a.length > 0 && a.every((x) => x.categoria === c);
  const noLugar = useCadastradosNoLugar(aberta && chaves(extra).length === 1 && extra.lugar ? extra.lugar : undefined);
  const t = soma(a, 't'), h = soma(a, 'h'), ha = soma(a, 'ha'), l = soma(a, 'l'), caminhao = soma(a, 'litros') - l;
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={titulo} pe={(a.length > 0 || usar) && <>
      {a.length > 0 && <Button asChild className="text-base"><Link to={linkAtendimentos(ano, f)}>{a.length === 1 ? 'Ver o atendimento' : `Ver os ${inteiro(a.length)} atendimentos`}</Link></Button>}
      {usar && <Button variant="outline" className="text-base" onClick={usar}>Filtrar a página por isto</Button>}
    </>}>
      <Destaque numero={comUnidade(total, medida)}>{medida === 'n' ? (a.length === 1 ? 'serviço feito' : 'serviços feitos') : MEDIDAS[medida].explica} em {ano}. {comparar(total, soma(b, medida), ano, medida)}</Destaque>
      {!a.length ? <p className="py-6 text-foreground/70">Nenhum serviço aqui em {ano}.</p> : <>
        {f.mes === undefined && total > 0 && <><Titulo>Mês a mês</Titulo><Colunas valores={porMes(a, v)} antes={antes.length ? porMes(antes, v) : null} ano={ano} medida={medida} alt={90} /></>}
        <div className="grid gap-x-7 sm:grid-cols-2">
          {f.tipo === undefined && <Grupo titulo="Serviços" medida={medida} itens={ranking(a, null, (x) => x.tipo, v, base.nomes.tipo)} />}
          {f.lugar === undefined && <Grupo titulo="Assentamentos" medida={medida} itens={ranking(a, null, (x) => x.lugar, v, base.nomes.lugar)} />}
          {f.quem === undefined && <Grupo titulo="Quem fez" medida={medida} itens={ranking(a, null, (x) => x.quem, v, base.nomes.quem)} />}
          <div><Titulo>No total</Titulo><dl>
            <Linha nome="Produtores atendidos">{inteiro(produtores(a))}</Linha>
            {noLugar.data !== undefined && <Linha nome="Produtores cadastrados aqui">{inteiro(noLugar.data)}</Linha>}
            {t > 0 && <Linha nome={so(CALCARIO) ? 'Calcário distribuído' : so(INSUMOS) ? 'Insumos transportados' : 'Calcário e insumos'}>{quantia(t, 't')} t</Linha>}
            {h > 0 && <Linha nome="Horas de máquina">{comUnidade(h, 'h')}</Linha>}
            {ha > 0 && <Linha nome="Hectares na grade">{comUnidade(ha, 'ha')}</Linha>}
            {l > 0 && <Linha nome="Diesel">{comUnidade(l, 'l')}</Linha>}
            {caminhao > 0 && <Linha nome="Diesel do calcário">{comUnidade(caminhao, 'l')}</Linha>}
            {!!cadastrados && <Linha nome="Pedidos novos no mês">{inteiro(cadastrados)}</Linha>}
          </dl></div>
        </div>
      </>}
    </Janela>
  );
}

export function JanelaEntregas({ aberta, fechar, de, base, ano, filtro, titulo }: Comum & { titulo: string }) {
  const a = filtrarEntregues(base.entregues, ano, filtro), antes = filtrarEntregues(base.entregues, ano - 1, filtro), b = ateHoje(antes, ano), n = contaEntregas(a);
  // Uma linha por entrega, para somar por lugar sem repetir os itens.
  const unicas = [...new Map(a.map((x) => [x.entrega, x])).values()];
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={titulo} pe={n > 0 && <Button asChild className="text-base"><Link to={linkEntregas(ano, filtro)}>{n === 1 ? 'Ver a entrega' : `Ver as ${inteiro(n)} entregas`}</Link></Button>}>
      <Destaque numero={inteiro(produtores(a))}>{produtores(a) === 1 ? 'produtor atendido' : 'produtores atendidos'} em {ano}. {base.entregues.some((x) => x.ano === ano - 1) && comparar(produtores(a), produtores(b), ano)}</Destaque>
      {!n ? <p className="py-6 text-foreground/70">Nenhuma entrega aqui em {ano}.</p> : <>
        {filtro.mes === undefined && <><Titulo>Entregas mês a mês</Titulo><Colunas valores={entregasPorMes(a)} antes={antes.length ? entregasPorMes(antes) : null} ano={ano} alt={90} /></>}
        <div className="grid gap-x-7 sm:grid-cols-2">
          <Grupo titulo="Itens entregues" itens={ranking(a, null, (x) => x.tipo, (x) => x.q, base.nomes.tipo)} />
          {filtro.lugar === undefined && <Grupo titulo="Entregas por assentamento" itens={ranking(unicas, null, (x) => x.lugar, () => 1, base.nomes.lugar)} />}
        </div>
      </>}
    </Janela>
  );
}

export function JanelaPedidos({ aberta, fechar, de, ano, dados }: Pick<Comum, 'aberta' | 'fechar' | 'de' | 'ano'> & { dados: DadosAnalises }) {
  const do_ = (y: number) => dados.cadastrados.filter((x) => x[0] === y).reduce((t, x) => { t[x[1] - 1] = x[2]; return t; }, Array<number>(12).fill(0));
  const a = do_(ano), b = do_(ano - 1), tot = (l: number[]) => l.reduce((x, y) => x + y, 0);
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={`Pedidos novos em ${ano}`}>
      <Destaque numero={inteiro(tot(a))}>pedidos cadastrados em {ano}, feitos ou não. {tot(b) ? `Em ${ano - 1}, no ano todo, foram ${inteiro(tot(b))}.` : ''}</Destaque>
      <Titulo>Mês a mês</Titulo><Colunas valores={a} antes={tot(b) ? b : null} ano={ano} alt={120} />
    </Janela>
  );
}

export function JanelaManutencoes({ aberta, fechar, de, ano, lista }: Pick<Comum, 'aberta' | 'fechar' | 'de' | 'ano'> & { lista: DadosAnalises['manutencoes'] }) {
  const dia = (d: string) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const l = lista.map((m) => ({ ...m, dias: diasParados(m) })).sort((a, b) => b.dias - a.dias);
  return (
    <Janela aberta={aberta} fechar={fechar} de={de} titulo={`Manutenções em ${ano}`} pe={<Button asChild className="text-base"><Link to="/frota?aba=manutencoes">Ver as máquinas</Link></Button>}>
      <Destaque numero={tempoParado(l.reduce((t, m) => t + m.dias, 0))}>com máquina parada, em {l.length === 1 ? 'uma manutenção' : `${l.length} manutenções`}.</Destaque>
      <ul className="mt-4 divide-y">{l.map((m) => (
        <li key={m.id} className="flex items-start gap-3 py-3"><span className="min-w-0 flex-1"><span className="block font-semibold">{m.maquina ?? 'Máquina'}</span><span className="block break-words text-[15px] text-foreground/75">{m.descricao}</span>
          <span className="block text-sm text-foreground/70">{m.fim ? `${dia(m.inicio)} a ${dia(m.fim)}` : `desde ${dia(m.inicio)}, ainda parada`}</span></span><b className="whitespace-nowrap">{tempoParado(m.dias)}</b></li>
      ))}</ul>
    </Janela>
  );
}
