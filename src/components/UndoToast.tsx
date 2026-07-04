import { useGantt } from '../store/GanttContext';

export default function UndoToast() {
  const { undoMessage, performUndo, dismissUndo } = useGantt();
  if (!undoMessage) return null;

  return (
    <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
      <span>{undoMessage}</span>
      <button onClick={performUndo} className="font-semibold text-indigo-300 hover:text-indigo-200">
        Отменить
      </button>
      <button onClick={dismissUndo} className="text-slate-400 hover:text-slate-200">
        ✕
      </button>
    </div>
  );
}
