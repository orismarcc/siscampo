import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { semMovimento } from '@/components/vivo';

/** Janela de detalhes. Cresce a partir do que foi tocado; no celular, fica presa embaixo. */
export function Janela({ aberta, fechar, de, titulo, children, pe }: { aberta: boolean; fechar: () => void; de?: HTMLElement | null; titulo: string; children: ReactNode; pe?: ReactNode }) {
  return (
    <D.Root open={aberta} onOpenChange={(o) => { if (!o) fechar(); }}>
      <D.Portal>
        <D.Overlay className="an-fundo fixed inset-0 z-50 bg-[#0b120aa6]" />
        <D.Content aria-describedby={undefined} onCloseAutoFocus={(e) => { if (de?.isConnected) { e.preventDefault(); de.focus({ preventScroll: true }); } }}
          className="an an-janela fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col overflow-hidden rounded-t-[20px] bg-card shadow-2xl outline-none sm:inset-0 sm:m-auto sm:h-fit sm:max-h-[88dvh] sm:w-[calc(100%-2rem)] sm:max-w-[620px] sm:rounded-[20px]">
          <Cresce de={de} />
          <header className="flex items-center gap-3 px-5 pb-2 pt-4">
            <D.Title className="min-w-0 flex-1 text-balance text-xl font-bold leading-tight tracking-tight">{titulo}</D.Title>
            <D.Close className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border" aria-label="Fechar"><X className="h-5 w-5" /></D.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
          {pe && <footer className="flex flex-wrap gap-2 border-t px-5 py-3 [&>*]:min-h-12 [&>*]:flex-[1_1_200px]">{pe}</footer>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Anima a janela assim que ela existe; fica fora do desenho. */
function Cresce({ de }: { de?: HTMLElement | null }) {
  const eu = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const j = eu.current?.parentElement;
    if (!j?.animate || semMovimento()) return;
    const b = j.getBoundingClientRect(), a = de?.isConnected ? de.getBoundingClientRect() : null;
    const inicio = a?.width && b.width
      ? `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${Math.max(0.08, a.width / b.width)}, ${Math.max(0.05, a.height / b.height)})`
      : 'translateY(40px)';
    j.animate([{ transform: inicio, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={eu} hidden />;
}
