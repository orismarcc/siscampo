import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarrasDosMeses, Destaque, DestaqueLinha, DestaqueNumero, DestaqueTraco } from '@/components/vivo';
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
      <Destaque valor={`${ano}/${mes}/${meses[mes]}`} className="sm:w-72 sm:shrink-0">
        <h2 className="text-[19px] font-bold leading-tight tracking-tight sm:text-[21px]">{meses[mes] === 1 ? 'Finalizado' : 'Finalizados'} em {MESES[mes]}</h2>
        <DestaqueNumero texto={String(meses[mes])} legenda={meses[mes] === 1 ? 'atendimento' : 'atendimentos'} />
        <DestaqueTraco />
        <dl><DestaqueLinha nome="No ano">{total}</DestaqueLinha></dl>
        <Link to="/services?tab=archived" className="-mx-4 -mb-2 mt-auto flex min-h-12 items-center gap-1 rounded-b-[13px] border-t px-4 font-bold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:-mx-5 sm:px-5">Ver os finalizados<ChevronRight aria-hidden className="vivo-gesto gesto-anda h-5 w-5" /></Link>
      </Destaque>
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
