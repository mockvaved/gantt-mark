import { CircleAlert, Info, X } from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { MOD } from '../lib/platform';

export default function Toast() {
  const { toast, canUndoToast, undo, dismissToast } = useGantt();
  if (!toast) return null;
  const Icon = toast.tone === 'error' ? CircleAlert : Info;

  return (
    <div
      key={toast.id}
      role="status"
      className="animate-toast fixed bottom-6 left-1/2 z-[80] flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-xl bg-slate-900 py-2.5 pr-2 pl-3.5 text-sm text-white shadow-2xl shadow-slate-900/30"
    >
      <Icon size={16} className={`flex-shrink-0 ${toast.tone === 'error' ? 'text-rose-400' : 'text-indigo-300'}`} />
      <span className="truncate">{toast.message}</span>
      {canUndoToast && (
        <button
          onClick={() => {
            undo();
            dismissToast();
          }}
          className="flex-shrink-0 rounded-md px-2 py-1 font-semibold text-indigo-300 hover:bg-white/10 hover:text-indigo-200"
          title={`${MOD}Z`}
        >
          Отменить
        </button>
      )}
      <button
        onClick={dismissToast}
        className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-slate-200"
        aria-label="Закрыть"
      >
        <X size={14} />
      </button>
    </div>
  );
}
