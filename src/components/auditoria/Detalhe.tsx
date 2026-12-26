import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ExternalLink, History } from 'lucide-react';
import { Janela } from '@/components/analises/Janela';
import { Frase, Icone } from '@/components/auditoria/Diario';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { semMovimento } from '@/components/vivo';
import { useHistoria } from '@/hooks/useAuditoria';
import { camposVisiveis, diaPorExtenso, enderecoDoRegistro, hora, nomeDoCampo, nomeDoModulo, refazer, tituloDaMudanca, tomDa, troca, type Mudanca, type Quadro } from '@/lib/auditoria';
import { chaveDoDia } from '@/lib/calendario';

type Nomes = Record<string, string>;
const quando = (em: string) => `${diaPorExtenso(chaveDoDia(new Date(em)))}, às ${hora(em)}`;
const SemAutor = () => <p className="rounded-xl bg-muted px-3.5 py-2.5 text-[15px]">O sistema não guardou o nome de quem fez. Acontece no cadastro de usuários e nas rotinas automáticas.</p>;

function Ficha({ q }: { q: Quadro }) {
  return (
    <dl className="aud-ficha overflow-hidden rounded-xl border-[1.5px]" data-morta={q.passo?.acao === 'DELETE'}>
      {q.ficha.map((x) => <div key={x.campo} data-mudou={x.antes !== null}><dt>{nomeDoCampo(x.campo)}</dt><dd>{x.antes !== null && <s>{x.antes}</s>}{x.valor}</dd></div>)}
      {!q.ficha.length && <div><dt>Sem detalhes</dt><dd>Nada guardado neste passo</dd></div>}
    </dl>
  );
}

/** A mudança tocada no diário e, na mesma janela, a história inteira do registro. */
export function Detalhe({ m, nomes, de, fechar }: { m: Mudanca | null; nomes: Nomes; de: HTMLElement | null; fechar: () => void }) {
  const [i, setI] = useState<number | null>(null), { data, isLoading, isError, refetch } = useHistoria(m);
  useEffect(() => setI(null), [m?.id]);
  const passos = useRef<HTMLDivElement>(null);
  useEffect(() => { const c = passos.current, b = c?.querySelector<HTMLElement>('[aria-pressed="true"]'); if (c && b) c.scrollTo?.({ left: b.offsetLeft - c.clientWidth / 2 + b.offsetWidth / 2, behavior: semMovimento() ? 'auto' : 'smooth' }); }, [i]);
  if (!m) return <Janela aberta={false} fechar={fechar} de={de} titulo="">{null}</Janela>;

  const quadros = data ? refazer(data) : [], aqui = quadros.findIndex((q) => q.passo?.id === m.id), q = i === null ? null : quadros[i], todos = { ...nomes, ...data?.nomes };
  const titulo = tituloDaMudanca(m, todos), acabou = data?.passos[data.passos.length - 1]?.acao === 'DELETE', endereco = acabou || m.acao === 'DELETE' ? null : enderecoDoRegistro(m);
  const abrirRegistro = endereco && <Button asChild variant="outline" className="vivo-tecla text-base"><Link to={endereco}><ExternalLink aria-hidden className="mr-2 h-5 w-5" />Abrir o registro</Link></Button>;
  const botao = 'vivo-tecla text-base';

  if (q && i !== null) {
    const p = q.passo && { ...q.passo, ref: m.ref, nome: m.nome, servico: null };
    return (
      <Janela aberta fechar={fechar} de={de} titulo={titulo} pe={<div className="grid grid-cols-2 gap-2 [&>button]:h-12 [&>button]:px-2">
        <Button variant="outline" className={botao} disabled={i === 0} onClick={() => setI(i - 1)}><ArrowLeft aria-hidden className="mr-2 h-5 w-5" />Voltar um passo</Button>
        <Button className={botao} disabled={i === quadros.length - 1} onClick={() => setI(i + 1)}>Avançar<ArrowRight aria-hidden className="ml-2 h-5 w-5" /></Button></div>}>
        <div className="aud space-y-3">
          <button type="button" onClick={() => setI(null)} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[15px] font-semibold text-primary"><ArrowLeft aria-hidden className="h-5 w-5" />Voltar para a mudança</button>
          <div ref={passos} className="aud-passos" role="group" aria-label="Passos da história">{quadros.map((x, n) => <button key={n} type="button" data-foi={n <= i} aria-pressed={n === i} aria-label={`Passo ${n + 1} de ${quadros.length}`} onClick={() => setI(n)}><span>{n + 1}</span></button>)}</div>
          {data && data.total > data.passos.length && <p className="text-[15px] text-foreground/75">São {data.total} passos. Aqui estão os {data.passos.length} mais novos.</p>}
          <div key={i} className="aud-entra space-y-3">
            <div className="flex items-start gap-3" aria-live="polite">{p ? <Icone tom={tomDa(p)} /> : <span className="aud-icone" aria-hidden><History /></span>}
              <div className="min-w-0 text-[17px] leading-snug">{p ? <Frase m={p} nomes={todos} /> : <b>Como estava antes da primeira mudança guardada</b>}<p className="text-[15px] text-foreground/75">{p ? quando(p.em) : 'O histórico começou em julho de 2026.'}</p></div></div>
            <Ficha q={q} />
          </div>
        </div>
      </Janela>
    );
  }

  const campos = m.acao === 'UPDATE' ? camposVisiveis(m.campos) : [], inteira = m.acao === 'INSERT' || m.acao === 'DELETE';
  return (
    <Janela aberta fechar={fechar} de={de} titulo={titulo} pe={<>
      {quadros.length > 1 && <Button className={botao} onClick={() => setI(aqui < 0 ? quadros.length - 1 : aqui)}><History aria-hidden className="mr-2 h-5 w-5" />Ver a história toda ({quadros.length})</Button>}
      {abrirRegistro}
      <Button variant="outline" className={botao} onClick={fechar}>Fechar</Button></>}>
      <div className="aud space-y-3.5">
        <p className="-mt-1 text-[15px] text-foreground/75">{[nomeDoModulo(m.tabela), m.servico && todos[m.servico]].filter(Boolean).join(', ')}</p>
        <div className="flex items-start gap-3"><Icone tom={tomDa(m)} /><div className="min-w-0 text-[17px] leading-snug"><Frase m={m} nomes={todos} /><p className="text-[15px] text-foreground/75">{quando(m.em)}</p></div></div>
        {!m.quem && <SemAutor />}
        {m.acao === 'PASSWORD_RESET' && <p className="text-[16px]">A senha não fica guardada aqui, só o aviso de que foi trocada.</p>}
        {!!campos.length && <dl className="aud-ficha overflow-hidden rounded-xl border-[1.5px]">{campos.map((c) => { const t = troca(c, m.antes[c], m.depois[c], todos); return <div key={c}><dt>{nomeDoCampo(c)}</dt><dd><s>{t.antes}</s>{t.depois}</dd></div>; })}</dl>}
        {inteira && (aqui >= 0 ? <div className="space-y-2"><h3 className="text-[17px] font-bold">{m.acao === 'DELETE' ? 'O que foi excluído' : 'O que foi cadastrado'}</h3><Ficha q={quadros[aqui]} /></div> : isLoading && <Skeleton className="h-40 rounded-xl" />)}
        {isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] p-3.5"><p className="flex-[1_1_200px] font-semibold">Não foi possível carregar a história.</p><Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => refetch()}>Tentar de novo</Button></div>}
      </div>
    </Janela>
  );
}
