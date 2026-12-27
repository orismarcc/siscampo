import { useRef, useState, type CSSProperties } from 'react';
import { ClipboardCheck, FileDown, FileText, Loader2 } from 'lucide-react';
import './configuracoes.css';
import { Falhou } from '@/components/entregas/Pecas';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Casas, NumeroVivo } from '@/components/vivo';
import { useToast } from '@/hooks/use-toast';
import { atividadesDoMes, useContasDoAno } from '@/hooks/useConfiguracoes';
import { useHoje } from '@/hooks/useHoje';
import { inteiro } from '@/lib/analises';
import { friendlyDbError } from '@/lib/dbErrors';
import { MESES } from '@/lib/painel';

const PRIMEIRO_ANO = 2024;
const atendimentos = (n: number) => `${inteiro(n)} ${n === 1 ? 'atendimento' : 'atendimentos'}`;
const maiuscula = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Um arquivo por vez; o segundo toque não baixa de novo. */
function useBaixar() {
  const { toast } = useToast(), ocupado = useRef(false), [qual, setQual] = useState('');
  const baixar = async (nome: string, fazer: () => Promise<string>) => {
    if (ocupado.current) return;
    ocupado.current = true; setQual(nome);
    try { const description = await fazer(); toast({ title: `${nome} baixado`, description }); }
    catch (e) { toast({ title: `O ${nome} não foi baixado`, description: friendlyDbError(e as Error), variant: 'destructive' }); }
    finally { ocupado.current = false; setQual(''); }
  };
  return { baixar, qual };
}

const Baixar = ({ nome, qual, principal, curto, travado, onClick }: { nome: string; qual: string; principal?: boolean; curto?: boolean; travado?: boolean; onClick: () => void }) => (
  <Button variant={principal ? 'default' : 'outline'} disabled={!!qual || travado} onClick={onClick} className={`vivo-tecla h-12 flex-[1_1_140px] text-base ${curto ? 'sm:max-w-[220px]' : ''} ${principal ? '' : 'bg-card'}`}>
    {qual === nome ? <Loader2 aria-hidden className="mr-2 h-5 w-5 animate-spin" /> : <FileDown aria-hidden className="gesto-desce mr-2 h-5 w-5" />}{qual === nome ? 'Preparando' : `Baixar ${nome}`}
  </Button>
);

const Anos = ({ anos, ano, de, escolher }: { anos: number[]; ano: number; de: string; escolher: (a: number) => void }) => (
  <div role="group" aria-label={`Ano do ${de}`} className="flex w-fit overflow-hidden rounded-xl border-[1.5px] bg-card">
    {anos.map((a) => <button key={a} type="button" aria-pressed={a === ano} onClick={() => escolher(a)} className="min-h-11 border-l px-4 text-base font-semibold tabular-nums transition-colors first:border-l-0 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{a}</button>)}
  </div>
);

function Avi({ hoje }: { hoje: string }) {
  const [esteAno, esteMes] = hoje.split('-').map(Number);
  const [ano, setAno] = useState(esteAno), [mes, setMes] = useState(esteMes), { baixar, qual } = useBaixar();
  const conta = useContasDoAno(ano), anterior = useContasDoAno(ano - 1), m = conta.data?.meses, a = anterior.data?.meses;
  const maior = Math.max(1, ...(m ?? []), ...(a ?? [])), alto = (v: number) => (v ? Math.max(3, (v / maior) * 56) : 0), n = m?.[mes - 1] ?? 0;
  const futuro = (i: number) => ano === esteAno && i > esteMes;
  const gerar = () => baixar('AVI', async () => {
    const [{ generateAVI, MONTHS_PT }, l] = await Promise.all([import('@/utils/aviGenerator'), atividadesDoMes(ano, mes)]);
    const url = URL.createObjectURL(await generateAVI(mes, ano, l)), link = document.createElement('a');
    link.href = url; link.download = `AVI_${MONTHS_PT[mes]}_${ano}.docx`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    return `${maiuscula(MESES[mes - 1])} de ${ano}, com ${atendimentos(l.length)}`;
  });
  return (
    <Bloco icone={FileText} titulo="AVI do mês" legenda="Prestação de contas da verba indenizatória, em Word" pulso={`${ano}-${mes}`} corpo="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p>Escolha o mês. O número é de atendimentos finalizados.</p><Anos anos={[esteAno, esteAno - 1]} ano={ano} de="AVI" escolher={(x) => { setAno(x); if (x === esteAno && mes > esteMes) setMes(esteMes); }} /></div>
      {conta.isError && <Falhou texto="Não foi possível contar os atendimentos." tentar={() => void conta.refetch()} />}
      {!m ? !conta.isError && <Skeleton className="h-64 rounded-xl min-[900px]:h-32" /> : <>
        <div key={ano} className="cfg-meses">{m.map((v, i) => (
          <button key={i} type="button" disabled={futuro(i + 1)} aria-pressed={mes === i + 1} onClick={() => setMes(i + 1)} aria-label={`${maiuscula(MESES[i])}: ${atendimentos(v)}${a ? `, e ${inteiro(a[i])} em ${ano - 1}` : ''}`}>
            <b>{futuro(i + 1) ? '' : inteiro(v)}</b><span className="cfg-par" aria-hidden><i style={{ height: alto(v), '--i': i } as CSSProperties} />{a && <i className="a" style={{ height: alto(a[i]), '--i': i } as CSSProperties} />}</span><span>{maiuscula(MESES[i].slice(0, 3))}</span>
          </button>))}</div>
        {a && <p className="cfg-chave" aria-hidden><span><i />{ano}</span><span><i className="a" />{ano - 1}</span></p>}
      </>}
      <div className="flex flex-wrap items-center gap-3 border-t pt-3.5">
        <p className="flex-[1_1_220px]"><b className="block text-xl tracking-tight">{maiuscula(MESES[mes - 1])} de {ano}</b>{m && (n ? `${atendimentos(n)} ${n === 1 ? 'entra' : 'entram'} no documento` : 'Nenhum atendimento finalizado. O documento sai sem atividades.')}</p>
        <Baixar nome="AVI" qual={qual} principal curto onClick={gerar} />
      </div>
    </Bloco>
  );
}

function Ater({ hoje }: { hoje: string }) {
  const esteAno = Number(hoje.slice(0, 4)), [ano, setAno] = useState(esteAno), { baixar, qual } = useBaixar(), conta = useContasDoAno(ano), c = conta.data;
  const gerar = (nome: 'PDF' | 'Excel') => baixar(nome, async () => {
    const r = await import('@/utils/aterReport'), g = await r.fetchAterData(ano);
    if (!g.length) throw new Error(`Nenhum atendimento finalizado em ${ano}.`);
    (nome === 'PDF' ? r.generateAterPDF : r.generateAterExcel)(g, ano);
    return `ATER de ${ano}, com ${atendimentos(g.reduce((s, x) => s + x.services.length, 0))}`;
  });
  return (
    <Bloco icone={ClipboardCheck} titulo="Relatório de ATER" legenda="Assistência técnica do ano, separada por responsável técnico" pulso={String(ano)} corpo="space-y-3.5">
      <Anos anos={[esteAno, esteAno - 1, esteAno - 2].filter((a) => a >= PRIMEIRO_ANO)} ano={ano} de="ATER" escolher={setAno} />
      {conta.isError && <Falhou texto="Não foi possível contar os atendimentos." tentar={() => void conta.refetch()} />}
      {!c ? !conta.isError && <Skeleton className="h-20 rounded-xl" /> : <>
        <Casas>
          <p className="px-4 py-3"><NumeroVivo texto={inteiro(c.total)} className="text-[28px] font-bold" /><span className="block text-[15px]">{c.total === 1 ? 'finalizado' : 'finalizados'} em {ano}</span></p>
          <p className="px-4 py-3"><NumeroVivo texto={inteiro(c.total - c.semResponsavel)} className="text-[28px] font-bold" /><span className="block text-[15px]">com responsável técnico informado</span></p>
        </Casas>
        {c.semResponsavel > 0 && <p className="rounded-xl bg-amber-100 px-3.5 py-3 text-amber-950 dark:bg-amber-950 dark:text-amber-100">{c.semResponsavel === 1 ? '1 está sem responsável informado e sai' : `${inteiro(c.semResponsavel)} estão sem responsável informado e saem`} no nome do responsável técnico padrão.</p>}
      </>}
      <p className="text-[15px] text-foreground/75">O arquivo traz CPF e telefone dos produtores. Guarde em lugar seguro.</p>
      <div className="flex flex-wrap gap-3 border-t pt-3.5"><Baixar nome="PDF" qual={qual} principal travado={!c?.total} onClick={() => gerar('PDF')} /><Baixar nome="Excel" qual={qual} travado={!c?.total} onClick={() => gerar('Excel')} /></div>
    </Bloco>
  );
}

/** Só o escritório vê: fica fora do arquivo principal, que o operador leva no celular. */
export default function Documentos() {
  const hoje = useHoje();
  return <section aria-label="Documentos para baixar" className="space-y-4"><h2 className="text-lg font-bold">Documentos para baixar</h2><Avi hoje={hoje} /><Ater hoje={hoje} /></section>;
}
