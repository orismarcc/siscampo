import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CircleHelp, Lightbulb } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/contexts/AuthContext';
import { ajudaDaPagina, usandoTelaAntiga } from '@/lib/ajuda';
import { cn } from '@/lib/utils';

/** "Ajuda?" no canto de cima de todas as páginas. Fica no topo para nunca cobrir um botão. */
export function BotaoAjuda({ className }: { className?: string }) {
  const [aberta, setAberta] = useState(false);
  const { pathname, search } = useLocation();
  const { isAssistente } = useAuth();
  const ajuda = ajudaDaPagina(pathname, search, isAssistente);
  if (!ajuda) return null;
  return (
    <>
      <button type="button" onClick={() => setAberta(true)} aria-haspopup="dialog"
        className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold outline-none transition-[background-color,transform] focus-visible:ring-2 focus-visible:ring-ring active:scale-95 motion-reduce:transition-none', className)}>
        <CircleHelp className="h-[18px] w-[18px]" aria-hidden />Ajuda?
      </button>
      <Sheet open={aberta} onOpenChange={setAberta}>
        <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-5 sm:max-w-md sm:p-6">
          <SheetHeader className="pr-8 text-left">
            <SheetTitle className="text-2xl">{ajuda.nome}</SheetTitle>
            <SheetDescription className="text-base text-foreground/80">{ajuda.paraQue}</SheetDescription>
          </SheetHeader>
          {aberta && usandoTelaAntiga(pathname) && <p role="note" className="mt-4 rounded-lg bg-amber-100 px-3 py-2 text-[15px] text-amber-950 dark:bg-amber-950 dark:text-amber-100">Você está na versão antiga desta tela. As instruções abaixo são da nova.</p>}
          {ajuda.tarefas.length > 0 && (<>
            <h3 className="mb-1 mt-6 text-base font-bold">Como fazer</h3>
            <Accordion type="single" collapsible defaultValue="0" className="border-t">
              {ajuda.tarefas.map((t, i) => (
                <AccordionItem key={t.como} value={String(i)}>
                  <AccordionTrigger className="min-h-12 py-3 text-left text-base font-semibold hover:no-underline">{t.como}</AccordionTrigger>
                  <AccordionContent>
                    <ol className="space-y-2.5">
                      {t.passos.map((p, n) => (
                        <li key={p} className="flex gap-3 text-[15px] leading-relaxed">
                          {t.passos.length > 1 && <span className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground" aria-hidden>{n + 1}</span>}
                          <span className="min-w-0">{p}</span>
                        </li>
                      ))}
                    </ol>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </>)}
          {ajuda.dica && <p className="mt-6 flex gap-3 rounded-xl bg-primary/10 p-4 text-[15px] leading-relaxed"><Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /><span>{ajuda.dica}</span></p>}
        </SheetContent>
      </Sheet>
    </>
  );
}
