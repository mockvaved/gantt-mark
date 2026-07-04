import { useMemo, useRef, useState } from 'react';
import { useGantt } from '../store/GanttContext';
import { MIN_DAY_WIDTH, MAX_DAY_WIDTH } from '../lib/layout';
import { serializeProject, parseProjectFile } from '../lib/projectFile';
import { todayISO } from '../lib/dateUtils';

function Btn({
  onClick,
  disabled,
  title,
  active,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'bg-indigo-600 text-white hover:bg-indigo-500'
          : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

export default function Topbar({ onExport }: { onExport: () => void }) {
  const {
    state,
    selectedId,
    linkSourceId,
    setLinkSourceId,
    addTask,
    addSubtask,
    addMilestone,
    setZoom,
    loadDemo,
    clearAll,
    importProject,
    showCriticalPath,
    setShowCriticalPath,
    assigneeFilter,
    setAssigneeFilter,
  } = useGantt();
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedTask = state.tasks.find((t) => t.id === selectedId) ?? null;
  const assignees = useMemo(
    () => Array.from(new Set(state.tasks.map((t) => t.assignee).filter((a): a is string => !!a))).sort(),
    [state.tasks],
  );

  function handleClear() {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    clearAll();
    setConfirmClear(false);
  }

  function handleSaveProject() {
    const json = serializeProject(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mark-gantt-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportClick() {
    fileInputRef.current?.click();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseProjectFile(String(reader.result));
      if (parsed) {
        importProject(parsed);
      } else {
        window.alert('Не удалось прочитать файл проекта: неверный формат.');
      }
    };
    reader.readAsText(file);
  }

  return (
    <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
      <div className="mr-1 flex items-center gap-2">
        <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white">
            <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
          </svg>
        </div>
        <span className="text-base font-bold tracking-tight text-slate-900">МАРК</span>
      </div>
      <div className="mx-1 h-6 w-px bg-slate-200" />

      <Btn onClick={() => addTask()} title="Добавить корневую задачу">
        + Задача
      </Btn>
      <Btn
        onClick={() => selectedId && addSubtask(selectedId)}
        disabled={!selectedId}
        title={selectedId ? 'Добавить подзадачу к выбранной' : 'Выберите задачу'}
      >
        + Подзадача
      </Btn>
      <Btn onClick={() => addMilestone(selectedTask?.parentId ?? null)} title="Добавить веху">
        ◆ Веха
      </Btn>
      <Btn
        onClick={() => (linkSourceId ? setLinkSourceId(null) : selectedId && setLinkSourceId(selectedId))}
        disabled={!selectedId && !linkSourceId}
        active={!!linkSourceId}
        title={linkSourceId ? 'Кликните по задаче-цели (Esc — отмена)' : 'Связать выбранную задачу с другой'}
      >
        🔗 Связи
      </Btn>

      <div className="mx-1 h-6 w-px bg-slate-200" />

      <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1 py-0.5">
        <button
          className="rounded px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          onClick={() => setZoom(state.dayWidth - 6)}
          disabled={state.dayWidth <= MIN_DAY_WIDTH}
          title="Уменьшить масштаб"
        >
          −
        </button>
        <span className="w-8 text-center text-xs text-slate-500">{state.dayWidth}px</span>
        <button
          className="rounded px-2 py-1 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-30"
          onClick={() => setZoom(state.dayWidth + 6)}
          disabled={state.dayWidth >= MAX_DAY_WIDTH}
          title="Увеличить масштаб"
        >
          +
        </button>
      </div>

      <Btn
        onClick={() => setShowCriticalPath(!showCriticalPath)}
        active={showCriticalPath}
        title="Подсветить критический путь"
      >
        ⚡ Крит. путь
      </Btn>

      <select
        value={assigneeFilter ?? ''}
        onChange={(e) => setAssigneeFilter(e.target.value || null)}
        title="Фильтр по ответственному"
        className={`rounded-md border px-2 py-1.5 text-sm focus:outline-none ${
          assigneeFilter
            ? 'border-indigo-300 bg-indigo-50 font-medium text-indigo-700'
            : 'border-slate-200 bg-white text-slate-700'
        }`}
      >
        <option value="">Все ответственные</option>
        {assignees.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>

      <div className="ml-auto flex items-center gap-2">
        <Btn onClick={loadDemo} title="Загрузить демо-проект">
          ✨ Демо
        </Btn>
        <Btn onClick={handleClear} title="Удалить все задачи">
          {confirmClear ? 'Точно очистить?' : '🗑 Очистить'}
        </Btn>
        <div className="mx-1 h-6 w-px bg-slate-200" />
        <Btn onClick={handleImportClick} title="Импортировать проект из .json файла">
          📂 Импорт
        </Btn>
        <Btn onClick={handleSaveProject} title="Сохранить проект в .json файл, чтобы продолжить позже">
          💾 Сохранить
        </Btn>
        <Btn onClick={onExport} title="Экспорт диаграммы в PlantUML">
          ⬇ Экспорт
        </Btn>
      </div>
      <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
    </div>
  );
}
