import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { Janela } from '@/components/analises/Janela';
import { Button } from '@/components/ui/button';
import { SEM, iniciais, porLugar, quemPodeIr, semQuem, type Filas, type Pronto } from '@/lib/filas';
import { Foto } from './Pecas';

export interface Pedido { filtro: string; marcados: string[]; direto?: boolean; de: HTMLElement | null }

/** Marcar os atendimentos e escolher quem vai. Nada é passado sem os dois passos. */
export function Distribuir({ d, pedido, fotos, gravando, erro, fechar, passar }: { d: Filas; pedido: Pedido; fotos?: Record<string, string>; gravando: boolean; erro: string; fechar: () => void; passar: (ids: string[], para: string) => void }) {
  const [filtro, setFiltro] = useState(pedido.filtro), [marca, setMarca] = useState(() => new Set(pedido.marcados)), [passo, setPasso] = useState(pedido.direto ? 2 : 1), [para, setPara] = useState('');
  const todos = semQuem(d), nome = (id: string | null) => d.operadores.find((o) => o.id === id)?.nome ?? 'operador removido';
  const vistos = todos.filter((i) => (filtro === 'todos' ? true : filtro === 'desativados' ? !!i.operador : (i.operador ?? SEM) === filtro));
  // Se alguém passou ou finalizou um deles enquanto a janela estava aberta, ele sai da conta.
  const marcados = todos.filter((i) => marca.has(i.id)), n = marcados.length, no2 = passo === 2 && n > 0, opcoes = no2 ? quemPodeIr(d, marcados) : [], alvo = opcoes.find((x) => x.o.id === para && !x.naoFaz);
  const mudar = (l: Pronto[], ligar: boolean) => { setPara(''); setMarca((m) => { const s = new Set(m); l.forEach((i) => (ligar ? s.add(i.id) : s.delete(i.id))); return s; }); };
  // Trocar o filtro começa a marcação de novo: ninguém passa sem querer o que não está vendo.
  const filtrar = (f: string) => { setFiltro(f); setMarca(new Set()); setPara(''); };
  const filtros = [['todos', 'Todos'], ['desativados', 'De desativados'], [SEM, 'Sem operador'], ...(['todos', 'desativados', SEM].includes(pedido.filtro) ? [] : [[pedido.filtro, `De ${nome(pedido.filtro)}`]])];
  return (
    <Janela aberta fechar={() => { if (!gravando) fechar(); }} de={pedido.de} titulo={no2 ? 'Escolha quem vai' : 'Marque os atendimentos'} pe={no2 ? <>
      <Button className="vivo-tecla h-auto whitespace-normal text-base" disabled={!alvo || gravando} onClick={() => alvo && passar(marcados.map((i) => i.id), alvo.o.id)}>{gravando && <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" />}{alvo ? `Passar ${n} para ${alvo.o.nome}` : 'Escolha uma pessoa'}</Button>
      <Button variant="outline" className="vivo-tecla text-base" disabled={gravando} onClick={() => setPasso(1)}>Mudar os marcados ({n})</Button>
    </> : <Button className="vivo-tecla text-base" disabled={!n} onClick={() => setPasso(2)}>{n ? `Escolher quem vai (${n} ${n === 1 ? 'marcado' : 'marcados'})` : 'Marque pelo menos um'}</Button>}>
      <div className="fil-j" key={no2 ? 2 : 1}>
        {erro && <p role="alert" className="mb-3 rounded-xl border-[1.5px] border-destructive p-3 font-semibold">{erro}</p>}
        {no2 ? (
          <div className="fil-c" role="radiogroup" aria-label="Quem vai">
            {!opcoes.some((x) => !x.naoFaz) && <p className="p-4 font-semibold">{opcoes.length ? 'Nenhum operador ativo faz todos os marcados. Marque um serviço por vez, ou inclua o serviço no cadastro do operador, em Colaboradores.' : 'Nenhum operador ativo. Cadastre ou reative um em Colaboradores.'}</p>}
            {opcoes.map(({ o, naFila, atende, naoFaz }) => (
              <button key={o.id} type="button" role="radio" aria-checked={alvo?.o.id === o.id} disabled={!!naoFaz || gravando} className="fil-r" onClick={() => setPara(o.id)}>
                <span className="fil-av" data-tom={naoFaz ? 'cinza' : ''} aria-hidden>{iniciais(o.nome)}</span>
                <span className="q"><strong>{o.nome}</strong><span>{naoFaz ? `Não faz ${naoFaz}` : `${o.tipos.map((t) => t.nome).join(', ') || 'Todos os serviços'}, ${naFila ? `${naFila} na fila agora` : 'fila vazia'}`}</span>{!naoFaz && atende > 0 && <span>{atende === n ? 'Já atende o lugar de todos' : `Já atende o lugar de ${atende} de ${n}`}</span>}</span>
                {!naoFaz && <span className="fil-ver">{alvo?.o.id === o.id ? 'Escolhido' : 'Escolher'}</span>}
              </button>))}
          </div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Quais mostrar">{filtros.map(([v, t]) => <button key={v} type="button" aria-pressed={filtro === v} className="fil-op" onClick={() => filtrar(v)}>{t}</button>)}</div>
            {!vistos.length ? <p className="rounded-2xl border-[1.5px] border-dashed p-8 text-center">Nenhum atendimento aqui.</p> : <div className="fil-c">{porLugar(vistos).map((g) => { const cheio = g.itens.every((i) => marca.has(i.id)); return (
              <section key={g.id} aria-label={g.nome}>
                <div className="fil-cab"><h3 className="min-w-0">{g.nome} ({g.itens.length})</h3><button type="button" className="min-h-11 shrink-0 text-primary" aria-label={`${cheio ? 'Desmarcar' : 'Marcar'} todos de ${g.nome}`} onClick={() => mudar(g.itens, !cheio)}>{cheio ? 'Desmarcar todos' : 'Marcar todos'}</button></div>
                {g.itens.map((i) => <button key={i.id} type="button" role="checkbox" aria-checked={marca.has(i.id)} className="fil-r" onClick={() => mudar([i], !marca.has(i.id))}><span className="fil-cx" aria-hidden>{marca.has(i.id) && <Check className="h-4 w-4" strokeWidth={3.5} />}</span><Foto i={i} fotos={fotos} /><span className="q"><strong>{i.produtor}</strong><span>{i.tipo ?? 'Serviço'}, {i.operador ? `era de ${nome(i.operador)}` : 'sem operador'}</span></span></button>)}
              </section>); })}</div>}
          </>)}
      </div>
    </Janela>
  );
}
