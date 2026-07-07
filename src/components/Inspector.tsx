import { useGantt } from '../store/GanttContext';
import { computeEffectiveRanges } from '../lib/scheduling';
import { sprintNumberForDate } from '../lib/sprints';
import { formatShort } from '../lib/dateUtils';
import { colorForName } from '../lib/layout';
import type { DepType } from '../types';

const DEP_LABELS: Record<DepType, string> = {
  FS: 'Финиш → Старт',
  SS: 'Старт → Старт',
  FF: 'Финиш → Финиш',
  SF: 'Старт → Финиш',
};

export default function Inspector() {
  const {
    state,
    selectedId,
    setSelectedId,
    updateTask,
    deleteTask,
    deleteDependency,
    updateDependency,
  } = useGantt();

  const task = state.tasks.find((t) => t.id === selectedId) ?? null;

  if (!task) {
    return (
      <div className="flex w-80 flex-shrink-0 flex-col items-center justify-center border-l border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
        Выберите задачу на диаграмме или в списке слева, чтобы отредактировать её здесь.
      </div>
    );
  }

  const children = state.tasks.filter((t) => t.parentId === task.id);
  const hasChildren = children.length > 0;
  const ranges = computeEffectiveRanges(state.tasks);
  const effective = ranges.get(task.id)!;
  const isAutoLocked = task.rollup === 'auto' && hasChildren;

  const incoming = state.dependencies.filter((d) => d.to === task.id);
  const outgoing = state.dependencies.filter((d) => d.from === task.id);
  const byId = new Map(state.tasks.map((t) => [t.id, t]));

  const startSprint = sprintNumberForDate(effective.start);
  const endSprint = sprintNumberForDate(effective.end);
  const sprintLabel = startSprint === endSprint ? `Спринт ${startSprint}` : `Спринты ${startSprint}–${endSprint}`;

  function handleDelete() {
    deleteTask(task!.id);
  }

  return (
    <div className="flex w-80 flex-shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-700">Свойства задачи</h2>
        <button
          onClick={() => setSelectedId(null)}
          className="rounded px-1.5 py-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
        >
          ✕
        </button>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
          Название
          <input
            type="text"
            value={task.title}
            onChange={(e) => updateTask(task.id, { title: e.target.value })}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </label>

        <div className="rounded-md bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500">{sprintLabel}</div>

        <div className="flex gap-2">
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
            {task.milestone ? 'Дата' : 'Начало'}
            <input
              type="date"
              value={isAutoLocked ? effective.start : task.start}
              disabled={isAutoLocked}
              onChange={(e) => {
                const v = e.target.value;
                updateTask(task.id, task.milestone ? { start: v, end: v } : { start: v });
              }}
              className="rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>
          {!task.milestone && (
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
              Окончание
              <input
                type="date"
                value={isAutoLocked ? effective.end : task.end}
                disabled={isAutoLocked}
                min={task.start}
                onChange={(e) => updateTask(task.id, { end: e.target.value })}
                className="rounded-md border border-slate-200 px-2 py-1.5 text-sm text-slate-800 disabled:bg-slate-100 disabled:text-slate-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </label>
          )}
        </div>
        {isAutoLocked && (
          <p className="-mt-2 text-[11px] text-slate-400">
            Даты вычисляются автоматически по подзадачам. Отключите «Тайминг от подзадач», чтобы задать вручную.
          </p>
        )}

        <div className="flex gap-2">
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
            Ответственный
            <input
              type="text"
              value={task.assignee ?? ''}
              placeholder="Имя"
              onChange={(e) => updateTask(task.id, { assignee: e.target.value || undefined })}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
            <span className="flex items-center gap-1.5">
              Стрим
              {task.stream && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: colorForName(task.stream) }}
                />
              )}
            </span>
            <input
              type="text"
              value={task.stream ?? ''}
              placeholder="Напр. Backend"
              onChange={(e) => updateTask(task.id, { stream: e.target.value || undefined })}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
          Комментарий
          <textarea
            value={task.comment ?? ''}
            placeholder="Заметки по задаче..."
            rows={3}
            onChange={(e) => updateTask(task.id, { comment: e.target.value || undefined })}
            className="resize-none rounded-md border border-slate-200 px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
          />
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={!!task.done}
            onChange={(e) => updateTask(task.id, { done: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-400"
          />
          Завершена
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={!!task.milestone}
            onChange={(e) =>
              updateTask(task.id, {
                milestone: e.target.checked,
                end: e.target.checked ? task.start : task.end,
              })
            }
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-400"
          />
          Веха
        </label>

        {hasChildren && !task.milestone && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={task.rollup === 'auto'}
              onChange={(e) => updateTask(task.id, { rollup: e.target.checked ? 'auto' : 'free' })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-400"
            />
            Тайминг от подзадач
          </label>
        )}

        {hasChildren && (
          <div className="border-t border-slate-100 pt-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Подзадачи ({children.length})
            </h3>
            <div className="flex flex-col gap-1.5">
              {children.map((c) => {
                const cr = ranges.get(c.id)!;
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1.5 text-left text-xs hover:bg-slate-100"
                  >
                    <span className="flex-1 truncate text-slate-700">{c.title}</span>
                    <span className="flex-shrink-0 text-slate-500">{c.assignee ?? '—'}</span>
                    <span className="flex-shrink-0 text-slate-400">{formatShort(cr.end)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="border-t border-slate-100 pt-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Зависимости
          </h3>
          {incoming.length === 0 && outgoing.length === 0 && (
            <p className="text-xs text-slate-400">
              Нет связей. Нажмите 🔗 у задачи и кликните по цели.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            {incoming.map((d) => (
              <div key={d.id} className="flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1.5 text-xs">
                <span className="flex-1 truncate text-slate-600">
                  ← {byId.get(d.from)?.title ?? '?'}
                </span>
                <select
                  value={d.type}
                  onChange={(e) => updateDependency(d.id, { type: e.target.value as DepType })}
                  className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[11px]"
                >
                  {(Object.keys(DEP_LABELS) as DepType[]).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => deleteDependency(d.id)}
                  className="text-slate-400 hover:text-red-600"
                  title="Удалить связь"
                >
                  🗑
                </button>
              </div>
            ))}
            {outgoing.map((d) => (
              <div key={d.id} className="flex items-center gap-1.5 rounded-md bg-slate-50 px-2 py-1.5 text-xs">
                <span className="flex-1 truncate text-slate-600">
                  → {byId.get(d.to)?.title ?? '?'}
                </span>
                <select
                  value={d.type}
                  onChange={(e) => updateDependency(d.id, { type: e.target.value as DepType })}
                  className="rounded border border-slate-200 bg-white px-1 py-0.5 text-[11px]"
                >
                  {(Object.keys(DEP_LABELS) as DepType[]).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => deleteDependency(d.id)}
                  className="text-slate-400 hover:text-red-600"
                  title="Удалить связь"
                >
                  🗑
                </button>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleDelete}
          className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-100"
        >
          🗑 Удалить задачу
        </button>
      </div>
    </div>
  );
}
