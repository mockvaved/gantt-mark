import type { RefObject } from 'react';
import { useGantt } from '../store/GanttContext';
import { visibleRows } from '../lib/tree';
import { ROW_HEIGHT, TREE_WIDTH, HEADER_HEIGHT, colorForName, initials } from '../lib/layout';

export default function TaskTree({
  scrollRef,
  onScroll,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  const {
    state,
    selectedId,
    setSelectedId,
    linkSourceId,
    setLinkSourceId,
    addDependency,
    addSubtask,
    deleteTask,
    toggleCollapse,
    updateTask,
    assigneeFilter,
  } = useGantt();

  const rows = visibleRows(state.tasks, assigneeFilter ? (t) => t.assignee === assigneeFilter : undefined);

  function handleRowClick(taskId: string) {
    if (linkSourceId) {
      if (linkSourceId === taskId) {
        setLinkSourceId(null);
      } else {
        addDependency(linkSourceId, taskId);
        setSelectedId(taskId);
        setLinkSourceId(null);
      }
      return;
    }
    setSelectedId(taskId);
  }

  function handleDelete(e: React.MouseEvent, taskId: string) {
    e.stopPropagation();
    deleteTask(taskId);
  }

  return (
    <div
      className="flex flex-shrink-0 flex-col border-r border-slate-200 bg-white"
      style={{ width: TREE_WIDTH }}
    >
      <div
        className="flex flex-shrink-0 items-center border-b border-slate-200 bg-slate-50 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400"
        style={{ height: HEADER_HEIGHT }}
      >
        Задачи ({state.tasks.length})
      </div>
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto overflow-x-hidden">
        {rows.length === 0 && (
          <div className="px-4 py-6 text-sm text-slate-400">
            {assigneeFilter
              ? `Нет задач с ответственным «${assigneeFilter}».`
              : 'Пока нет задач. Нажмите «+ Задача» или «Демо» на верхней панели.'}
          </div>
        )}
        {rows.map(({ task, depth, hasChildren }) => {
          const isSelected = task.id === selectedId;
          const isLinkSource = task.id === linkSourceId;
          return (
            <div
              key={task.id}
              onClick={() => handleRowClick(task.id)}
              className={`group flex items-center border-b border-slate-100 pr-2 text-sm ${
                linkSourceId ? 'cursor-crosshair' : 'cursor-pointer'
              } ${
                isLinkSource
                  ? 'bg-amber-50'
                  : isSelected
                    ? 'bg-indigo-50'
                    : 'hover:bg-slate-50'
              }`}
              style={{
                height: ROW_HEIGHT,
                paddingLeft: 8 + depth * 18,
                borderLeft: `3px solid ${task.stream ? colorForName(task.stream) : 'transparent'}`,
              }}
              title={task.stream ? `${task.title} · ${task.stream}` : task.title}
            >
              {hasChildren ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(task.id);
                  }}
                  className="mr-1 flex h-4 w-4 flex-shrink-0 items-center justify-center text-slate-400 hover:text-slate-700"
                >
                  {task.collapsed ? '▸' : '▾'}
                </button>
              ) : (
                <span className="mr-1 w-4 flex-shrink-0" />
              )}

              <input
                type="checkbox"
                checked={!!task.done}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => updateTask(task.id, { done: e.target.checked })}
                title="Отметить как завершённую"
                className="mr-1.5 h-3.5 w-3.5 flex-shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-400"
              />

              <span
                className={`mr-1.5 flex-shrink-0 ${task.milestone ? 'text-amber-500' : 'text-indigo-400'}`}
              >
                {task.milestone ? '◆' : '▤'}
              </span>

              <span
                className={`flex-1 truncate ${
                  task.done
                    ? 'text-slate-400 line-through'
                    : isSelected
                      ? 'font-semibold text-slate-800'
                      : 'text-slate-700'
                }`}
              >
                {task.title}
              </span>

              {task.rollup === 'auto' && hasChildren && (
                <span className="mr-1.5 flex-shrink-0 rounded bg-slate-100 px-1 text-[10px] text-slate-400">
                  авто
                </span>
              )}

              {task.assignee && (
                <span
                  className="mr-1.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                  style={{ background: colorForName(task.assignee) }}
                  title={task.assignee}
                >
                  {initials(task.assignee)}
                </span>
              )}

              <span className="hidden flex-shrink-0 items-center gap-0.5 group-hover:flex">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    addSubtask(task.id);
                  }}
                  className="rounded px-1 text-xs text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  title="Добавить подзадачу"
                >
                  +
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setLinkSourceId(task.id);
                  }}
                  className="rounded px-1 text-xs text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  title="Создать зависимость от этой задачи"
                >
                  🔗
                </button>
                <button
                  onClick={(e) => handleDelete(e, task.id)}
                  className="rounded px-1 text-xs text-slate-400 hover:bg-red-100 hover:text-red-600"
                  title="Удалить"
                >
                  🗑
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
