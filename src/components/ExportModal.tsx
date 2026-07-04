import { useState } from 'react';
import { useGantt } from '../store/GanttContext';
import { exportToPlantUML } from '../lib/plantuml';

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const { state } = useGantt();
  const [copied, setCopied] = useState(false);
  const puml = exportToPlantUML(state.tasks, state.dependencies);

  function handleCopy() {
    navigator.clipboard.writeText(puml).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleDownload() {
    const blob = new Blob([puml], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gantt.puml';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-700">Экспорт в PlantUML</h2>
          <button onClick={onClose} className="rounded px-1.5 py-0.5 text-slate-400 hover:bg-slate-100">
            ✕
          </button>
        </div>
        <pre className="flex-1 overflow-auto whitespace-pre-wrap break-words bg-slate-50 p-4 text-xs text-slate-700">
          {puml}
        </pre>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button
            onClick={handleCopy}
            className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? '✓ Скопировано' : 'Копировать'}
          </button>
          <button
            onClick={handleDownload}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Скачать .puml
          </button>
        </div>
      </div>
    </div>
  );
}
