import { useState } from 'react';
import { ChevronRight, MapPin } from 'lucide-react';
import { Linha } from '@/components/analises/Detalhes';
import { Janela } from '@/components/analises/Janela';
import { Cena } from '@/components/servicos/Cartao';
import { Button } from '@/components/ui/button';
import { dataCurta } from '@/lib/dams';
import { situacao, textoDaLista, type Operador, type Pronto } from '@/lib/filas';

export const Ver = ({ children }: { children?: React.ReactNode }) => <span className="fil-ver">{children}<ChevronRight aria-hidden className="h-5 w-5" /></span>;
export const Selo = ({ i }: { i: Pronto }) => { const s = situacao(i); return <span className="fil-selo" data-tom={s.tom}>{s.nome}</span>; };
export const Foto = ({ i, fotos, className }: { i: Pick<Pronto, 'tipo' | 'grupo' | 'maquina' | 'foto'>; fotos?: Record<string, string>; className?: string }) => <Cena s={{ nome: i.tipo ?? '', grupo: i.grupo, maquina: i.maquina }} foto={i.foto ? fotos?.[i.foto] : undefined} className={className} />;

/** O essencial de um atendimento. Quem só consulta não vê os botões do escritório. */
export function JanelaPronto({ i, operador, de, fotos, fechar, abrir, escolher }: { i: Pronto; operador?: Operador; de: HTMLElement | null; fotos?: Record<string, string>; fechar: () => void; abrir?: () => void; escolher?: () => void }) {
  const mapa = i.lat !== null && i.lng !== null && (i.lat || i.lng) ? `https://www.google.com/maps?q=${i.lat},${i.lng}` : null;
  return (
    <Janela aberta fechar={fechar} de={de} titulo={i.produtor} pe={(escolher || abrir || mapa) && <>
      {escolher && <Button className="vivo-tecla text-base" onClick={escolher}>Escolher operador</Button>}
      {abrir && <Button variant={escolher ? 'outline' : 'default'} className="vivo-tecla text-base" onClick={abrir}>Abrir em Atendimentos</Button>}
      {mapa && <Button asChild variant="outline" className="vivo-tecla text-base"><a href={mapa} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden className="mr-2 h-5 w-5" />Ver no mapa</a></Button>}
    </>}>
      <div className="fil-j">
        <Foto i={i} fotos={fotos} className="mb-3 h-36 rounded-xl" />
        <Selo i={i} />
        <dl className="mt-3">
          <Linha nome="Serviço"><span className="whitespace-normal">{i.tipo ?? '-'}</span></Linha>
          <Linha nome="Assentamento"><span className="whitespace-normal">{i.lugar ?? '-'}</span></Linha>
          <Linha nome="Pedido em">{dataCurta(i.pedido) || '-'}</Linha>
          <Linha nome="Pagamento"><span className="whitespace-normal">{i.pago ? `${i.pago === 'dam' ? 'DAM paga' : 'Pago no posto'}${i.pago_em ? ` em ${dataCurta(i.pago_em)}` : ''}` : 'Ainda não pagou'}</span></Linha>
          <Linha nome={<span className="whitespace-nowrap">Operador</span>}><span className="whitespace-normal">{operador ? `${operador.nome}${operador.ativo ? '' : ' (desativado)'}` : 'Falta escolher'}</span></Linha>
        </dl>
      </div>
    </Janela>
  );
}

/** Mostra o texto antes; só sai quando a pessoa envia ou copia. */
export function JanelaLista({ o, itens, de, fechar }: { o: Operador; itens: Pronto[]; de: HTMLElement | null; fechar: () => void }) {
  const [aviso, setAviso] = useState(''), texto = textoDaLista(o, itens), envia = typeof navigator.share === 'function';
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setAviso('Copiada. Agora é só colar na conversa.'); } catch { setAviso('Não deu para copiar. Segure o dedo no texto acima e copie.'); } };
  const enviar = async () => { try { await navigator.share({ text: texto }); } catch (e) { if ((e as Error)?.name !== 'AbortError') setAviso('Não deu para enviar. Toque em Copiar.'); } };
  return (
    <Janela aberta fechar={fechar} de={de} titulo="Mandar a lista" pe={<>
      {envia && <Button className="vivo-tecla text-base" onClick={() => void enviar()}>Enviar</Button>}
      <Button variant={envia ? 'outline' : 'default'} className="vivo-tecla text-base" onClick={() => void copiar()}>Copiar</Button>
    </>}>
      <p className="select-text whitespace-pre-wrap break-words rounded-xl bg-muted p-4">{texto}</p>
      <p className="mt-3 text-[15px] text-foreground/75">Vai só o nome, o assentamento e o serviço. CPF, telefone e valores ficam de fora.</p>
      <p role="status" className="mt-2 font-semibold">{aviso}</p>
    </Janela>
  );
}
