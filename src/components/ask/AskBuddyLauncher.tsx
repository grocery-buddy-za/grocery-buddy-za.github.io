import {MessageSquare} from 'lucide-react';
import {lazy, Suspense, useState} from 'react';
import type {LanguageCode} from '../../types/grocery';

const AskBuddySheet = lazy(() =>
  import('./AskBuddySheet').then((m) => ({default: m.AskBuddySheet}))
);

interface AskBuddyLauncherProps {
  visible: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  language: LanguageCode;
  budget?: number;
  catalogueDate?: string;
  onAddToList: (query: string) => void;
  onOpenProduct: (productId: string) => void;
  onOpenSpecials: (query?: string) => void;
  onNotify: (msg: string) => void;
}

export function AskBuddyLauncher({
  visible,
  open: controlledOpen,
  onOpenChange,
  language,
  budget,
  catalogueDate,
  onAddToList,
  onOpenProduct,
  onOpenSpecials,
  onNotify,
}: AskBuddyLauncherProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setInternalOpen(next);
  };

  if (!visible && !open) return null;

  return (
    <>
      {visible && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask Buddy"
          data-testid="ask-buddy-fab"
          className="fixed bottom-20 lg:bottom-6 right-4 z-[45] min-h-[48px] inline-flex items-center gap-2 rounded-full bg-[var(--gb-brand)] px-4 py-2.5 text-sm font-semibold text-[var(--gb-on-brand)] shadow-lg hover:bg-[var(--gb-brand-hover)] active:scale-[0.98] transition-all"
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ask Buddy</span>
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <AskBuddySheet
            open={open}
            language={language}
            budget={budget}
            catalogueDate={catalogueDate}
            onClose={() => setOpen(false)}
            onAddToList={onAddToList}
            onOpenProduct={onOpenProduct}
            onOpenSpecials={onOpenSpecials}
            onNotify={onNotify}
          />
        </Suspense>
      )}
    </>
  );
}
