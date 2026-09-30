import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';

/**
 * Text input with a suggestion list. Picking a suggestion (click or Enter)
 * commits immediately — no need to click away. Typed text commits on Enter
 * or blur.
 */
export default function Combobox({
  value,
  options,
  onCommit,
  placeholder,
  clearOnCommit,
  renderOption,
  leading,
  createLabel = 'Добавить',
  autoFocus,
  className = '',
}: {
  /** Committed value shown in the field (single-value mode). */
  value: string;
  options: string[];
  onCommit: (value: string) => void;
  placeholder?: string;
  /** Multi-value mode: the field empties after each commit (tags). */
  clearOnCommit?: boolean;
  renderOption?: (option: string) => ReactNode;
  leading?: ReactNode;
  createLabel?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  // The user typed or navigated since focusing: Enter then picks the highlighted item.
  const [touched, setTouched] = useState(false);
  // Set by commit so the blur that may follow in the same event doesn't commit a stale draft.
  const justCommittedRef = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Follow external changes (undo, another task) while the user isn't typing.
  useEffect(() => {
    if (!focused) setDraft(clearOnCommit ? '' : value);
  }, [value, focused, clearOnCommit]);

  const query = draft.trim().toLowerCase();
  const suggestions = useMemo(() => {
    // An untouched single value shows the whole list, not just itself.
    const q = !clearOnCommit && draft === value ? '' : query;
    return options.filter((o) => o.toLowerCase().includes(q));
  }, [options, query, draft, value, clearOnCommit]);
  const canCreate = !!query && !options.some((o) => o.toLowerCase() === query) && draft.trim() !== value;
  const itemCount = suggestions.length + (canCreate ? 1 : 0);

  useEffect(() => {
    if (active >= itemCount) setActive(Math.max(0, itemCount - 1));
  }, [itemCount, active]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function commit(v: string) {
    const next = v.trim();
    justCommittedRef.current = true;
    setOpen(false);
    setActive(0);
    setTouched(false);
    if (clearOnCommit) {
      setDraft('');
      if (next) onCommit(next);
      return;
    }
    setDraft(next);
    if (next !== value) onCommit(next);
  }

  function pick(index: number) {
    if (index < suggestions.length) commit(suggestions[index]);
    else if (canCreate) commit(draft);
  }

  return (
    <div className={`relative ${className}`}>
      <div
        className={`flex h-9 items-center gap-2 rounded-lg bg-white px-2.5 ring-1 ring-inset transition-shadow ${
          focused ? 'ring-2 ring-indigo-500/60' : 'ring-slate-200 hover:ring-slate-300'
        }`}
        onMouseDown={(e) => {
          if (e.target !== inputRef.current) {
            e.preventDefault();
            inputRef.current?.focus();
            setOpen(true);
          }
        }}
      >
        {leading}
        <input
          ref={inputRef}
          type="text"
          value={draft}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(e) => {
            justCommittedRef.current = false;
            setDraft(e.target.value);
            setOpen(true);
            setTouched(true);
            setActive(0);
          }}
          onFocus={() => {
            setFocused(true);
            setOpen(true);
          }}
          onBlur={() => {
            setFocused(false);
            setOpen(false);
            setTouched(false);
            if (justCommittedRef.current) {
              justCommittedRef.current = false;
              return;
            }
            if (clearOnCommit ? draft.trim() : draft.trim() !== value) commit(draft);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setTouched(true);
              if (!open) setOpen(true);
              else setActive((a) => Math.min(itemCount - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setTouched(true);
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (open && touched && itemCount > 0) pick(active);
              else commit(draft);
              if (!clearOnCommit) inputRef.current?.blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              if (open) setOpen(false);
              else {
                setDraft(clearOnCommit ? '' : value);
                inputRef.current?.blur();
              }
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none"
        />
        {!clearOnCommit && value && (
          <button
            type="button"
            tabIndex={-1}
            title="Очистить"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDraft('');
              onCommit('');
            }}
            className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={13} />
          </button>
        )}
      </div>

      {open && itemCount > 0 && (
        <div
          ref={listRef}
          className="animate-pop absolute inset-x-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10"
        >
          {suggestions.map((o, i) => (
            <button
              key={o}
              type="button"
              data-active={i === active}
              // mousedown + preventDefault: commit before the input loses focus.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(i);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-sm ${
                i === active ? 'bg-slate-100 text-slate-900' : 'text-slate-700'
              }`}
            >
              {renderOption ? renderOption(o) : <span className="truncate">{o}</span>}
              {!clearOnCommit && o === value && <span className="ml-auto text-[11px] text-indigo-500">выбрано</span>}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              data-active={active === suggestions.length}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(suggestions.length);
              }}
              onMouseEnter={() => setActive(suggestions.length)}
              className={`flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-sm text-indigo-600 ${
                active === suggestions.length ? 'bg-indigo-50' : ''
              }`}
            >
              <Plus size={14} />
              <span className="truncate">
                {createLabel} «{draft.trim()}»
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
