import { useState, type ReactNode } from 'react';
import { Camera, ChevronRight } from 'lucide-react';

/** A foto do bem. Sem foto, ou se ela não abrir, diz isso. */
export function Foto({ src, nome }: { src: string | null; nome: string }) {
  const [quebrou, setQuebrou] = useState<string | null>(null), tem = src && quebrou !== src;
  return <span className="pat-ft">{tem ? <img src={src} alt={`Foto: ${nome}`} loading="lazy" decoding="async" onError={() => setQuebrou(src)} /> : <><Camera aria-hidden className="h-7 w-7" />{src ? 'A foto não abriu' : 'Sem foto'}</>}</span>;
}
export const Ver = ({ children }: { children: ReactNode }) => <span className="pat-ver">{children}<ChevronRight aria-hidden className="h-5 w-5" /></span>;
