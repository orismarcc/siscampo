// Dados de um produtor de associação: no caderno e na tela da Secretaria.
import { MapPin } from 'lucide-react';
import { Dados, TECLA } from '@/components/entregas/Pecas';
import { formatarCpf, mapa, type Associado } from '@/lib/caderno';

export const Marca = ({ sim }: { sim: boolean }) => <span className={`inline-block rounded-full px-2 py-0.5 text-[13px] font-semibold ${sim ? 'bg-emerald-100 text-emerald-950 dark:bg-emerald-950 dark:text-emerald-100' : 'bg-muted'}`}>{sim ? 'Associado' : 'Não associado'}</span>;

export function FichaDados({ p }: { p: Associado }) {
  const link = mapa(p);
  return <><p className="mb-2"><Marca sim={p.associado} /></p>
    <Dados l={[['CPF', formatarCpf(p.cpf)], ['Telefone', p.telefone], ['Assentamento ou comunidade', p.comunidade], ['Como chegar', p.referencia], ['Localização', link ? `${p.latitude}, ${p.longitude}` : 'Não marcada']]} />
    {link && <a className={`${TECLA} mt-3 w-full`} href={link} target="_blank" rel="noreferrer"><MapPin aria-hidden className="h-5 w-5" />Abrir no mapa</a>}</>;
}
