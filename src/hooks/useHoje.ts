import { useEffect, useState } from 'react';
import { diaDeHoje } from '@/lib/dams';

/** O dia de hoje, mesmo com a tela aberta de um dia para o outro. */
export function useHoje() {
  const [hoje, setHoje] = useState(() => diaDeHoje());
  useEffect(() => { const ver = () => setHoje(diaDeHoje()), t = setInterval(ver, 20000); document.addEventListener('visibilitychange', ver); return () => { clearInterval(t); document.removeEventListener('visibilitychange', ver); }; }, []);
  return hoje;
}
