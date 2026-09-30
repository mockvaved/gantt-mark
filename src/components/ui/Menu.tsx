import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import Button, { type ButtonProps } from './Button';

export type MenuItem =
  | {
      type?: 'item';
      label: string;
      icon?: LucideIcon;
      shortcut?: string;
      danger?: boolean;
      disabled?: boolean;
      checked?: boolean;
      /** Leading visual instead of an icon (avatar, color dot...). */
      leading?: ReactNode;
      onSelect: () => void;
    }
  | { type: 'separator' }
  | { type: 'label'; label: string };

type ActionItem = Extract<MenuItem, { onSelect: () => void }>;

function isAction(i: MenuItem): i is ActionItem {
  return i.type === undefined || i.type === 'item';
}

export interface MenuProps {
  items: MenuItem[];
  /** Viewport point: top-left corner for align "start", top-right for "end". */
  x: number;
  y: number;
  align?: 'start' | 'end';
  onClose: () => void;
  /** Clicks inside this element don't count as "outside" (the trigger button). */
  ignoreRef?: React.RefObject<HTMLElement | null>;
  minWidth?: number;
}

const GAP = 8;

export default function Menu({ items, x, y, align = 'start', onClose, ignoreRef, minWidth = 200 }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [active, setActive] = useState(-1);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Measure and keep the menu inside the viewport.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    let left = align === 'end' ? x - width : x;
    let top = y;
    if (left + width > window.innerWidth - GAP) left = window.innerWidth - width - GAP;
    if (left < GAP) left = GAP;
    if (top + height > window.innerHeight - GAP) top = Math.max(GAP, y - height - 4);
    setPos({ left, top });
  }, [x, y, align]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    function step(dir: 1 | -1) {
      const list = itemsRef.current;
      let i = activeRef.current;
      for (let n = 0; n < list.length; n++) {
        i = (i + dir + list.length) % list.length;
        const it = list[i];
        if (isAction(it) && !it.disabled) {
          setActive(i);
          return;
        }
      }
    }
    function onKey(e: KeyboardEvent) {
      // The menu is modal for the keyboard: nothing leaks to global shortcuts.
      e.stopPropagation();
      if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault();
        onCloseRef.current();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const it = itemsRef.current[activeRef.current];
        if (it && isAction(it) && !it.disabled) {
          onCloseRef.current();
          it.onSelect();
        }
      }
    }
    function onPointer(e: PointerEvent) {
      const target = e.target as Node;
      if (ref.current?.contains(target)) return;
      if (ignoreRef?.current?.contains(target)) return;
      onCloseRef.current();
    }
    // Close when the user scrolls elsewhere. Programmatic scrolling (e.g. the
    // chart revealing the task the menu was opened for) must not close it.
    function onWheel(e: WheelEvent) {
      if (ref.current?.contains(e.target as Node)) return;
      onCloseRef.current();
    }
    const close = () => onCloseRef.current();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('wheel', onWheel, { capture: true, passive: true });
    window.addEventListener('resize', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('wheel', onWheel, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('blur', close);
    };
  }, [ignoreRef]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      className="animate-pop fixed z-[70] flex flex-col rounded-xl border border-slate-200/80 bg-white/95 p-1 text-sm shadow-xl shadow-slate-900/10 backdrop-blur"
      style={{
        left: pos?.left ?? x,
        top: pos?.top ?? y,
        minWidth,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      {items.map((it, i) => {
        if (it.type === 'separator') return <div key={i} className="my-1 h-px bg-slate-100" />;
        if (it.type === 'label')
          return (
            <div key={i} className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {it.label}
            </div>
          );
        const Icon = it.icon;
        return (
          <button
            key={i}
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
            onClick={() => {
              onClose();
              it.onSelect();
            }}
            className={`flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              it.danger ? 'text-red-600' : 'text-slate-700'
            } ${active === i ? (it.danger ? 'bg-red-50' : 'bg-slate-100') : ''}`}
          >
            <span className="flex w-4 flex-shrink-0 items-center justify-center">
              {it.leading ?? (Icon ? <Icon size={15} className={it.danger ? '' : 'text-slate-500'} /> : null)}
            </span>
            <span className="flex-1 truncate">{it.label}</span>
            {it.checked && <Check size={14} className="text-indigo-600" />}
            {it.shortcut && <kbd className="ml-3 text-[11px] font-medium text-slate-400">{it.shortcut}</kbd>}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}

/** A button that opens a dropdown menu below itself. */
export function MenuButton({
  items,
  align = 'start',
  chevron = true,
  minWidth,
  ...buttonProps
}: ButtonProps & {
  items: MenuItem[] | (() => MenuItem[]);
  align?: 'start' | 'end';
  chevron?: boolean;
  minWidth?: number;
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

  function toggle() {
    if (anchor) {
      setAnchor(null);
      return;
    }
    const r = btnRef.current!.getBoundingClientRect();
    setAnchor({ x: align === 'end' ? r.right : r.left, y: r.bottom + 6 });
  }

  return (
    <>
      <Button
        ref={btnRef}
        {...buttonProps}
        pressed={buttonProps.pressed || !!anchor || undefined}
        onClick={toggle}
        trailing={
          chevron && !buttonProps.iconOnly ? (
            <ChevronDown size={14} className={`-mr-0.5 text-current opacity-60 transition-transform ${anchor ? 'rotate-180' : ''}`} />
          ) : (
            buttonProps.trailing
          )
        }
      />
      {anchor && (
        <Menu
          items={typeof items === 'function' ? items() : items}
          x={anchor.x}
          y={anchor.y}
          align={align}
          onClose={() => setAnchor(null)}
          ignoreRef={btnRef}
          minWidth={minWidth}
        />
      )}
    </>
  );
}
