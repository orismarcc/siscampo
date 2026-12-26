import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Camera, ClipboardList, Loader2, Package, Pencil, Trash2, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Casas, NumeroVivo } from '@/components/vivo';
import { useAuth } from '@/contexts/AuthContext';
import { useFotoDoServico } from '@/hooks/useServicos';
import { useDeleteDemandType } from '@/hooks/useSupabaseData';
import { inteiro } from '@/lib/analises';
import { haQuanto } from '@/lib/assentamentos';
import { dataCurta } from '@/lib/dams';
import { TIPOS_FOTO } from '@/lib/fotosAtendimento';
import { OPERATION_TYPES, ehEntrega, nomeDoGrupo, semOperador, usaOperador, type Servico, CREDITOS, figura } from '@/lib/servicos';
import { cn } from '@/lib/utils';
import { Cena, Chave, feitos } from './Cartao';

const TECLA = 'vivo-tecla inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-[1.5px] bg-card px-4 text-[15px] font-semibold disabled:opacity-50';
const Numero = ({ n, nome }: { n: string; nome: string }) => <p className="px-3 py-2.5"><b className="block text-[25px] leading-tight tracking-tight"><NumeroVivo texto={n} /></b><span className="block text-sm leading-tight">{nome}</span></p>;

/** Tudo de um serviço: a foto, os números, quem faz e os botões. */
export function Ficha({ s, foto, ligar, editar, fechar }: { s: Servico; foto?: string; ligar: (s: Servico) => void; editar: () => void; fechar: () => void }) {
  const ir = useNavigate(), { canDelete } = useAuth(), escolher = useRef<HTMLInputElement>(null), [confirmar, setConfirmar] = useState<'foto' | 'servico' | null>(null);
  const mudarFoto = useFotoDoServico(), excluir = useDeleteDemandType(), entrega = ehEntrega(s);
  const dados: [string, ReactNode][] = ([
    ['Quem faz', usaOperador(s) ? s.operadores.join(', ') || 'Nenhum operador ativo' : s.operadores.join(', ')], ['Descrição', s.descricao],
    ['Em execução', s.execucao > 0 && inteiro(s.execucao)], [entrega ? 'Última entrega' : 'Último finalizado', s.ultimo && `${dataCurta(s.ultimo)}, ${haQuanto(s.ultimo)}`],
    ['Combustível', !entrega && (s.distancia ? 'Cobrado pela distância' : 'Não cobra pela distância')], ['Conta em Análises como', OPERATION_TYPES.find((o) => o.value === s.maquina)?.label],
  ] as [string, ReactNode][]).filter(([, v]) => v);
  return (
    <div>
      <div className="relative">
        <Cena s={s} foto={foto} className="srv-capa srv-viva" />
        {mudarFoto.isPending && <span role="status" className="absolute inset-0 flex items-center justify-center gap-2 rounded-[14px] bg-[#0b120a99] text-base font-semibold text-white"><Loader2 aria-hidden className="h-6 w-6 animate-spin" />Guardando a foto</span>}
      </div>
      {!s.foto && <p className="mt-1.5 text-[15px] text-foreground/75">Foto de exemplo. Coloque a foto real da Secretaria.{CREDITOS[figura(s)] && <> {CREDITOS[figura(s)]}.</>}</p>}
      <input ref={escolher} type="file" accept={TIPOS_FOTO.join()} className="hidden" aria-label={`Foto de ${s.nome}`} onChange={(e) => { const arquivo = e.target.files?.[0]; e.target.value = ''; if (arquivo) mudarFoto.mutate({ s, arquivo }); }} />
      <div className="mt-2.5 flex flex-wrap gap-2.5 [&>*]:flex-auto">
        <button type="button" className={TECLA} disabled={mudarFoto.isPending} onClick={() => escolher.current?.click()}><Camera aria-hidden className="h-5 w-5 text-primary" />{s.foto ? 'Trocar a foto' : 'Colocar foto'}</button>
        {s.foto && canDelete && <button type="button" className={TECLA} disabled={mudarFoto.isPending} onClick={() => setConfirmar('foto')}><Undo2 aria-hidden className="h-5 w-5" />Tirar a foto</button>}
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-xl border-[1.5px] py-2.5 pl-4 pr-2">
        <p className="min-w-0 flex-1"><b className="block">{s.ligado ? 'Ligado' : 'Desligado'}</b><span className="text-[15px] text-foreground/75">{s.ligado ? 'Aparece ao fazer um pedido novo.' : 'Não aparece em pedidos novos.'}</span></p>
        <Chave s={s} ligar={ligar} />
      </div>
      <Casas className="mt-3 [&>*]:!flex-[1_1_96px]">
        <Numero n={inteiro(s.feitos)} nome={`${feitos(s)} no ano`} /><Numero n={inteiro(s.esperando)} nome="esperando" />
        {s.horas !== null && <Numero n={`${s.horas.toLocaleString('pt-BR')} h`} nome="em média" />}
      </Casas>
      {semOperador(s) && <p className="mt-3 flex items-start gap-2.5 rounded-xl bg-[hsl(42_100%_89%)] p-3.5 text-[hsl(43_100%_18%)]"><AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />{s.esperando === 1 ? 'Tem 1 pedido esperando' : `Tem ${inteiro(s.esperando)} pedidos esperando`} e nenhum operador ativo faz este serviço.</p>}
      <dl className="mt-2">{[['Grupo', nomeDoGrupo(s.grupo)] as [string, ReactNode], ...dados].map(([t, v]) => (
        <div key={t} className="grid gap-x-4 border-b py-2.5 last:border-0 sm:grid-cols-[180px_1fr]"><dt className="text-[15px] text-foreground/75">{t}</dt><dd className="whitespace-pre-line break-words font-medium">{v}</dd></div>))}</dl>

      <div className="mt-3 flex flex-wrap gap-2.5 [&>*]:flex-[1_1_120px]">
        <button type="button" className={cn(TECLA, '!basis-full border-primary bg-primary text-primary-foreground sm:!basis-[170px]')} onClick={() => ir(entrega ? '/deliveries' : `/services?tipo=${s.id}&grupo=todos`)}>{entrega ? <><Package aria-hidden className="h-5 w-5" />Abrir Entregas</> : <><ClipboardList aria-hidden className="h-5 w-5" />Ver atendimentos</>}</button>
        <button type="button" className={TECLA} onClick={editar}><Pencil aria-hidden className="h-5 w-5" />Editar</button>
        {canDelete && !s.em_uso && <button type="button" className={cn(TECLA, 'border-destructive/50 text-destructive')} disabled={excluir.isPending} onClick={() => setConfirmar('servico')}><Trash2 aria-hidden className="h-5 w-5" />Excluir</button>}
      </div>
      {canDelete && s.em_uso && <p className="mt-3 text-[15px] text-foreground/75">Este serviço já foi usado e faz parte do histórico. Para parar de oferecer, desligue.</p>}

      <ConfirmDialog open={confirmar === 'foto'} onOpenChange={(o) => !o && setConfirmar(null)} title="Tirar esta foto?" description="A foto é apagada e não dá para recuperar. No lugar volta a foto de exemplo." confirmLabel="Apagar a foto" variant="destructive" onConfirm={() => mudarFoto.mutate({ s, arquivo: null })} />
      <ConfirmDialog open={confirmar === 'servico'} onOpenChange={(o) => !o && setConfirmar(null)} title={`Excluir ${s.nome}?`} description={`${s.foto ? 'A foto dele também é apagada. ' : ''}Não dá para desfazer.`} confirmLabel="Excluir" variant="destructive"
        onConfirm={async () => { try { if (s.foto) await mudarFoto.mutateAsync({ s, arquivo: null }); await excluir.mutateAsync(s.id); fechar(); } catch { /* o aviso já apareceu */ } }} />
    </div>
  );
}
