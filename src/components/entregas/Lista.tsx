import { ChevronRight } from 'lucide-react';
import { comNome, type ItemEntrega } from '@/lib/entregas';
import { dataCurta } from '@/lib/dams';
import { Foto, Selo } from './Lotes';

export const estado = (e: Pick<ItemEntrega, 'feita' | 'dia'>) => (e.feita ? `Entregue ${dataCurta(e.dia, new Date().getFullYear() !== Number(e.dia?.slice(0, 4)))}` : 'Falta entregar');

/** Uma entrega. Com foto, na lista geral; sem foto, dentro do lote. */
export function Linha({ e, fotos, comFoto, titulo = 'pessoa', abrir }: { e: ItemEntrega; fotos?: Record<string, string>; comFoto?: boolean; titulo?: 'pessoa' | 'lote'; abrir: (id: string) => void }) {
  const lotes = e.lotes.map((l) => l.nome).join(', ') || e.tipo || 'Entrega', quanto = comNome(e.q, e.lotes[0]?.unidade, e.tipo);
  return (
    <button type="button" className={`ent-linha${comFoto ? ' com-foto' : ''}`} onClick={() => abrir(e.id)}>
      {comFoto && <Foto tipo={e.tipo} caminho={e.foto} fotos={fotos} />}
      <span className="min-w-0">
        <strong className="block break-words leading-snug">{titulo === 'pessoa' ? e.produtor : lotes}</strong>
        <span className="block text-[15px] leading-snug text-foreground/75">{quanto}{comFoto && titulo === 'pessoa' && <>, {lotes}</>}{comFoto && titulo === 'pessoa' && e.lugar && <span className="block">{e.lugar}</span>}{!e.feita && e.marcada && <span className="block">Marcada para {dataCurta(e.marcada)}</span>}</span>
      </span>
      <Selo tom={e.feita ? 'feita' : 'falta'}>{estado(e)}</Selo>
      <span className="ent-ver inline-flex items-center whitespace-nowrap font-bold text-primary"><span className="hidden sm:inline">Ver entrega</span><ChevronRight aria-hidden className="h-5 w-5" /></span>
    </button>
  );
}
