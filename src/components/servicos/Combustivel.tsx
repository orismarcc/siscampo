import { useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, Fuel, Loader2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Bloco, Casas, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useDeleteFuelUsage, useFuelUsage, useUpsertFuelUsage } from '@/hooks/useFuelData';
import { COMBUSTIVEIS, lerLitros, litros, mesesDoAno, totaisDoAno, PRINCIPAIS, type Registro } from '@/lib/servicos';
import { MESES as MINUSCULOS } from '@/lib/painel';
import { normalizeText } from '@/lib/text';

const MESES = MINUSCULOS.map((m) => m[0].toUpperCase() + m.slice(1));
const doisDigitos = (n: number) => String(n).padStart(2, '0');

/** Litros de cada combustível, mês a mês. É um controle à parte: não muda atendimentos nem DAMs. */
export function Combustivel() {
  const hoje = new Date(), esteAno = hoje.getFullYear(), { canDelete } = useAuth(), { data, isError, refetch } = useFuelUsage(), guardar = useUpsertFuelUsage(), apagar = useDeleteFuelUsage();
  const [ano, setAno] = useState(esteAno), [mes, setMes] = useState(hoje.getMonth()), [textos, setTextos] = useState<Record<string, string>>({}), [extras, setExtras] = useState<string[]>([]), [outro, setOutro] = useState(''), [erro, setErro] = useState(''), [confirmar, setConfirmar] = useState<Registro[] | null>(null);
  const rs = (data ?? []) as Registro[], meses = mesesDoAno(rs, ano), totais = totaisDoAno(rs, ano), maior = Math.max(1, ...meses.flatMap((m) => [m.total, m.antes])), temAntes = meses.some((m) => m.antes > 0), gravando = guardar.isPending || apagar.isPending;
  const ultimoAno = Math.max(esteAno, ...rs.map((r) => Number(r.reference_month.slice(0, 4)))), dia = `${ano}-${doisDigitos(mes + 1)}`, chave = (nome: string) => `${dia}|${nome}`;
  const registro = (nome: string) => rs.find((r) => r.fuel_type === nome && r.reference_month.startsWith(dia)), campos = [...new Set([...totais.map((t) => t.nome), ...extras])];
  const texto = (nome: string) => textos[chave(nome)] ?? (registro(nome) ? litros(Number(registro(nome)!.liters)) : '');
  const futuro = (m: number) => ano > esteAno || (ano === esteAno && m > hoje.getMonth());

  const acrescentar = () => {
    const nome = outro.trim().replace(/\s+/g, ' ');
    if (!nome) return;
    // "diesel s10" e "Diesel S10" são o mesmo combustível.
    const igual = [...COMBUSTIVEIS, ...rs.map((r) => r.fuel_type), ...campos].find((c) => normalizeText(c) === normalizeText(nome)) ?? nome;
    if (!campos.includes(igual)) setExtras((l) => [...l, igual]);
    setOutro('');
  };
  const gravar = async (tirar: Registro[]) => {
    const mudou = campos.flatMap((nome) => { const n = lerLitros(texto(nome)); return n !== null && n !== Number(registro(nome)?.liters ?? NaN) ? [{ fuel_type: nome, reference_month: `${dia}-01`, liters: n }] : []; });
    try {
      if (mudou.length) await guardar.mutateAsync(mudou);
      if (tirar.length) await apagar.mutateAsync(tirar.map((r) => r.id));
      setTextos((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !k.startsWith(dia))));
    } catch { /* o aviso já apareceu; o que foi digitado continua na tela */ }
  };
  const salvar = () => {
    const errado = campos.find((nome) => Number.isNaN(lerLitros(texto(nome))));
    if (errado) return setErro(`Confira os litros de ${errado}. Use só números, como 1.300 ou 1.300,50.`);
    const tirar = campos.flatMap((nome) => (lerLitros(texto(nome)) === null ? registro(nome) ?? [] : []));
    if (tirar.length && !canDelete) return setErro('Seu cargo não apaga registros. Para corrigir, escreva os litros certos.');
    setErro('');
    if (tirar.length) return setConfirmar(tirar);
    void gravar([]);
  };

  if (!data) return isError
    ? <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border-[1.5px] bg-card p-4"><p className="flex-[1_1_240px] font-semibold">Não foi possível carregar o combustível. Nada foi apagado.</p><Button variant="outline" className="vivo-tecla h-12 text-base" onClick={() => refetch()}>Tentar de novo</Button></div>
    : <div role="status" aria-label="Carregando o combustível"><Skeleton className="h-[420px] rounded-2xl" /></div>;
  const escolhido = meses[mes];
  return (
    <Bloco icone={Fuel} titulo="Combustível usado" legenda="Controle da Secretaria, à parte dos atendimentos. Toque em um mês para ver ou corrigir." pulso={String(ano)}>
      <div className="mb-4 flex items-center justify-center gap-2">
        <Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Ano anterior" disabled={ano <= 2020} onClick={() => { setAno(ano - 1); setErro(''); }}><ChevronLeft className="h-5 w-5" /></Button>
        <b className="min-w-[84px] text-center text-[22px] tabular-nums" aria-live="polite">{ano}</b>
        <Button variant="outline" size="icon" className="vivo-tecla h-12 w-12 bg-card" aria-label="Próximo ano" disabled={ano >= ultimoAno} onClick={() => { setAno(ano + 1); setErro(''); }}><ChevronRight className="h-5 w-5" /></Button>
      </div>
      <Casas className="[&>*]:!flex-[1_1_100px]">{totais.map((t) => (
        <p key={t.nome} className="px-3 py-2.5"><span aria-hidden className="mb-2 block h-1.5 rounded-full" style={{ background: `var(--c${t.cor})` }} /><b className="block text-[19px] leading-tight tracking-tight sm:text-[23px]"><NumeroVivo texto={`${litros(Math.round(t.litros))} L`} /></b><span className="block text-[15px] leading-tight">{t.nome}</span></p>))}</Casas>
      <div key={ano} role="group" aria-label={`Meses de ${ano}`} className="srv-meses mt-4">{meses.map((m) => (
        <button key={m.mes} type="button" className="srv-mes" aria-pressed={mes === m.mes} disabled={futuro(m.mes) && !m.tem} style={{ '--i': m.mes } as CSSProperties} onClick={() => { setMes(m.mes); setErro(''); }}
          aria-label={`${MESES[m.mes]}: ${m.tem ? `${litros(m.total)} litros` : 'sem registro'}${m.antes ? `. Em ${ano - 1}, ${litros(m.antes)} litros` : ''}`}>
          <span className="soma">{m.tem ? litros(Math.round(m.total)) : ''}</span>
          <span className="par">
            {temAntes && <span className="antes" style={{ height: `${(m.antes / maior) * 100}%`, visibility: m.antes ? undefined : 'hidden' }} />}
            {m.tem ? <span className="pilha">{m.partes.map((v, k) => v > 0 && <i key={k} style={{ height: `${(v / maior) * 174}px`, background: `var(--c${k})` }} />)}</span> : <span className={futuro(m.mes) ? 'pilha' : 'pilha vazio'} />}
          </span>
          <span className={futuro(m.mes) && !m.tem ? 'text-foreground/50' : undefined}>{MESES[m.mes].slice(0, 3).toLowerCase()}</span>
        </button>))}</div>
      {(temAntes || totais.length > PRINCIPAIS.length) && <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground/75">{temAntes && <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-sm border border-[#b4bec7] bg-[#dbe1e6]" />Total de {ano - 1}</span>}{totais.length > PRINCIPAIS.length && <span className="flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: 'var(--c3)' }} />Outros combustíveis</span>}</p>}

      <form className="mt-4 border-t-[1.5px] pt-4" onSubmit={(e) => { e.preventDefault(); if (!gravando) salvar(); }}>
        <h3 className="mb-3 text-lg font-bold">{MESES[mes]} de {ano}: {escolhido.tem ? `${litros(escolhido.total)} litros` : 'ainda sem registro'}</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{campos.map((nome) => (
          <div key={nome} className="min-w-0 space-y-1.5"><Label htmlFor={`comb-${nome}`}>{nome} (litros)</Label><Input id={`comb-${nome}`} inputMode="decimal" autoComplete="off" value={texto(nome)} onChange={(e) => { const v = e.target.value; setTextos((t) => ({ ...t, [chave(nome)]: v })); setErro(''); }} className="h-12 text-base tabular-nums" /></div>))}</div>
        <div className="mt-3 flex max-w-md items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1.5"><Label htmlFor="comb-outro">Outro combustível</Label><Input id="comb-outro" list="comb-lista" maxLength={40} value={outro} autoComplete="off" onChange={(e) => setOutro(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); acrescentar(); } }} className="h-12 text-base" /><datalist id="comb-lista">{COMBUSTIVEIS.filter((c) => !campos.includes(c)).map((c) => <option key={c} value={c} />)}</datalist></div>
          <Button type="button" variant="outline" className="vivo-tecla h-12 bg-card text-base" disabled={!outro.trim()} onClick={acrescentar}>Acrescentar</Button>
        </div>
        {erro && <p role="alert" className="mt-3 font-medium text-destructive">{erro}</p>}
        <Button type="submit" className="vivo-tecla mt-4 h-12 w-full px-6 text-base sm:w-auto" disabled={gravando || !campos.some((c) => chave(c) in textos)}>{gravando && <Loader2 className="mr-2 h-5 w-5 animate-spin" />}Guardar {MESES[mes].toLowerCase()}</Button>
      </form>
      <ConfirmDialog open={!!confirmar} onOpenChange={(o) => !o && setConfirmar(null)} title={`Apagar de ${MESES[mes].toLowerCase()} de ${ano}?`} confirmLabel="Apagar" variant="destructive" description={`Você deixou vazio: ${confirmar?.map((r) => `${r.fuel_type} (${litros(Number(r.liters))} litros)`).join(', ')}. O registro sai do controle.`} onConfirm={() => { const l = confirmar ?? []; setConfirmar(null); void gravar(l); }} />
    </Bloco>
  );
}
