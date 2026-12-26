import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarrasDosMeses, Destaque, DestaqueLinha, DestaqueNumero, DestaqueTraco, NumeroVivo } from '@/components/vivo';
import type { MesDams } from '@/hooks/useDams';
import { dinheiro, mesesDoGrafico, resumido } from '@/lib/dams';
import { MESES } from '@/lib/painel';

/** Recebido no mês (pago menos devolvido) e as barras do ano. Tocar em um mês abre a lista dele. */
export function RecebidoNoMes({ ano, anos, meses, mes, escolherMes, mudarAno }: {
  ano: number; anos: number[]; meses: MesDams[]; mes: number; escolherMes: (m: number) => void; mudarAno: (a: number) => void;
}) {
  const liquido = (m: MesDams) => m.pago - m.devolvido;
  const barras = mesesDoGrafico(ano, meses), atual = meses[mes];
  const noAno = meses.reduce((t, m) => ({ pago: t.pago + (Number(m.pago) || 0), devolvido: t.devolvido + (Number(m.devolvido) || 0) }), { pago: 0, devolvido: 0 });
  const contas = (m: { pago: number; devolvido: number }) => <>{dinheiro(m.pago)} pagos, {dinheiro(m.devolvido)} devolvidos</>;
  const total = noAno.pago - noAno.devolvido;

  return (
    <section aria-label="Recebido em DAMs" className="gap-6 space-y-4 lg:flex lg:items-stretch lg:space-y-0">
      <Destaque valor={total} className="lg:w-[420px] lg:shrink-0">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 className="text-[19px] font-bold leading-tight tracking-tight sm:text-[21px]">Total recebido em {ano}</h2>
          {anos.length > 1 && (
            <Select value={String(ano)} onValueChange={(v) => mudarAno(Number(v))}>
              <SelectTrigger aria-label="Ano" className="h-11 w-24 shrink-0 bg-card"><SelectValue /></SelectTrigger>
              <SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
            </Select>
          )}
        </div>
        <DestaqueNumero texto={dinheiro(total)} legenda={noAno.devolvido > 0 ? 'pagos menos devolvidos' : undefined} className="text-[34px] sm:text-[40px]" />
        {noAno.devolvido > 0 && <><DestaqueTraco /><dl><DestaqueLinha nome="Pagos">{dinheiro(noAno.pago)}</DestaqueLinha><DestaqueLinha nome="Devolvidos">{dinheiro(noAno.devolvido)}</DestaqueLinha></dl></>}
      </Destaque>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 lg:pt-3">
        <div className="sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-3">
          <p className="text-[15px]">Recebido em {MESES[mes]}</p>
          <p className="text-2xl font-bold leading-tight tracking-tight text-primary"><NumeroVivo texto={dinheiro(liquido(atual))} /></p>
          {atual.devolvido > 0 && <p className="text-sm">{contas(atual)}</p>}
        </div>
        <BarrasDosMeses escolhido={mes} escolher={escolherMes} barras={barras.map((m) => {
          const v = liquido(meses[m]);
          return { id: m, nome: MESES[m], valor: v, descricao: `${MESES[m]}: ${dinheiro(v)} recebidos`,
            rotulo: barras.length > 6 ? <><span className="sm:hidden">{resumido(v).replace(' mil', '').split(',')[0]}</span><span className="hidden sm:inline">{resumido(v)}</span></> : resumido(v) };
        })} />
      </div>
    </section>
  );
}
