import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import Button from './ui/Button';

export default function Modal({
  title,
  onClose,
  children,
  footer,
  width = 640,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div
      className="animate-fade fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/40 p-6 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="animate-pop flex max-h-[85vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl shadow-slate-900/20"
        style={{ maxWidth: width }}
      >
        <div className="flex items-center justify-between border-b border-slate-200 py-3 pr-3 pl-5">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          <Button size="sm" variant="ghost" iconOnly icon={X} onClick={onClose} aria-label="Закрыть" />
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
