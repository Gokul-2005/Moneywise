import { MoreVertical, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Props {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
}

/** "⋯" menu with Edit / Delete. Esc or an outside click closes it and returns focus. */
export function RowMenu({ label, onEdit, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const item = 'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-page';

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-control p-2 text-text-body hover:bg-page"
      >
        <MoreVertical size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-control border border-border bg-surface shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={`${item} text-text-heading`}
            onClick={choose(onEdit)}
          >
            <Pencil size={14} aria-hidden="true" /> Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={`${item} text-expense-text`}
            onClick={choose(onDelete)}
          >
            <Trash2 size={14} aria-hidden="true" /> Delete
          </button>
        </div>
      )}
    </div>
  );
}
