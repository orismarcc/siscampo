import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarrasDosMeses, Placa, PlacaLinha, PlacaNumero } from '@/components/vivo';
import { MESES, mesEmDestaque } from '@/lib/painel';

/** Finalizados do mês, com o ano inteiro ao lado. Tocar em um mês mostra o número dele. */
export function FinalizadosDoMes({ ano, anos, meses, mudarAno }: { ano: number; anos: number[]; meses: number[]; mudarAno: (ano: number) => void }) {
  const [escolhido, setEscolhido] = useState<number | null>(null);
  useEffect(() => setEscolhido(null), [ano]);
  const hoje = new Date();
  const mes = escolhido ?? mesEmDestaque(ano, hoje);
  const total = meses.reduce((a, b) => a + b, 0);

  return (
    <section aria-label="Atendimentos finalizados" className="gap-6 space-y-4 sm:flex sm:items-stretch sm:space-y-0">
      <Placa cor="folha" valor={total} className="sm:w-72 sm:shrink-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[26px] font-bold leading-[1.1] tracking-tight">{meses[mes] === 1 ? 'Finalizado' : 'Finalizados'} em {MESES[mes]}</h2>
          <PlacaNumero texto={String(meses[mes])} className="text-[38px]" />
        </div>
        <dl className="mt-3"><PlacaLinha nome="No ano">{total}</PlacaLinha></dl>
        <Link to="/services?tab=archived" className="-mb-2 inline-flex min-h-11 items-center self-start rounded text-[15px] font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-current">Ver os finalizados</Link>
      </Placa>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {anos.length > 1 && (
          <Select value={String(ano)} onValueChange={(v) => mudarAno(Number(v))}>
            <SelectTrigger aria-label="Ano" className="h-11 w-24 self-end border-primary/25 bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>{anos.map((a) => <SelectItem key={a} value={String(a)}>{a}</SelectItem>)}</SelectContent>
          </Select>
        )}
        <div className="mt-auto"><BarrasDosMeses escolhido={mes} escolher={setEscolhido} barras={meses.map((n, m) => ({ id: m, nome: MESES[m], valor: n, rotulo: n, descricao: `${MESES[m]}: ${n} finalizados`, futuro: ano === hoje.getFullYear() && m > hoje.getMonth() }))} /></div>
      </div>
    </section>
  );
}
