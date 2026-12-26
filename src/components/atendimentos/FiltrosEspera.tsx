import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Opcao = { valor: string; nome: string };
export interface CampoFiltro { id: string; nome: string; valor: string; padrao: string; opcoes: Opcao[]; mudar: (v: string) => void }
export interface DatasFiltro { de: string; ate: string; mudarDe: (v: string) => void; mudarAte: (v: string) => void }

const Campo = ({ id, nome, children }: { id: string; nome: string; children: ReactNode }) => (
  <div className="space-y-1.5"><Label htmlFor={id} className="text-sm">{nome}</Label>{children}</div>
);

/** Painel de filtros, aberto pelo botão "Filtrar". */
export function PainelFiltros({ campos, datas }: { campos: CampoFiltro[]; datas: DatasFiltro }) {
  return (
    <div id="painel-filtros" className="grid gap-4 rounded-xl border bg-card p-4 animate-in fade-in-0 slide-in-from-top-2 duration-200 motion-reduce:animate-none sm:grid-cols-2 lg:grid-cols-4">
      {campos.map((c) => (
        <Campo key={c.id} id={`filtro-${c.id}`} nome={c.nome}>
          <Select value={c.valor} onValueChange={c.mudar}>
            <SelectTrigger id={`filtro-${c.id}`} className="h-11"><SelectValue /></SelectTrigger>
            <SelectContent>{c.opcoes.map((o) => <SelectItem key={o.valor} value={o.valor}>{o.nome}</SelectItem>)}</SelectContent>
          </Select>
        </Campo>
      ))}
      <Campo id="filtro-de" nome="Pedido a partir de"><Input id="filtro-de" type="date" className="h-11" value={datas.de} onChange={(e) => datas.mudarDe(e.target.value)} /></Campo>
      <Campo id="filtro-ate" nome="Pedido até"><Input id="filtro-ate" type="date" className="h-11" value={datas.ate} onChange={(e) => datas.mudarAte(e.target.value)} /></Campo>
    </div>
  );
}

const br = (d: string) => d.split('-').reverse().join('/');

/** O que está filtrado agora, cada um com o seu "tirar". */
export function FiltrosAtivos({ campos, datas, extras = [], limpar }: {
  campos: CampoFiltro[]; datas: DatasFiltro; extras?: { nome: string; tirar: () => void }[]; limpar: () => void;
}) {
  const ativos = [
    ...extras,
    ...campos.filter((c) => c.valor !== c.padrao).map((c) => ({
      nome: `${c.nome}: ${c.opcoes.find((o) => o.valor === c.valor)?.nome ?? c.valor}`, tirar: () => c.mudar(c.padrao),
    })),
    ...(datas.de ? [{ nome: `A partir de ${br(datas.de)}`, tirar: () => datas.mudarDe('') }] : []),
    ...(datas.ate ? [{ nome: `Até ${br(datas.ate)}`, tirar: () => datas.mudarAte('') }] : []),
  ];
  if (!ativos.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Filtros ligados">
      {ativos.map((a) => (
        <button key={a.nome} type="button" onClick={a.tirar} aria-label={`Tirar filtro ${a.nome}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary/10 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/20 animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none">
          {a.nome}<X className="h-4 w-4" aria-hidden />
        </button>
      ))}
      <Button variant="ghost" size="sm" onClick={limpar}>Limpar tudo</Button>
    </div>
  );
}
