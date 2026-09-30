import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ChartGantt,
  Check,
  ChevronRight,
  CornerDownRight,
  Diamond,
  Ellipsis,
  FunnelX,
  Link2,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { isDescendant, siblingsOf, type VisibleRow } from '../lib/tree';
import { ROW_HEIGHT, TREE_WIDTH, HEADER_HEIGHT, colorForName } from '../lib/layout';
import Button from './ui/Button';
import { Avatar, TeamPill } from './ui/People';

type DropZone = 'before' | 'after' | 'inside';

function RenameInput({ initial, onDone }: { initial: string; onDone: (value: string | null) => void }) {
  const doneRef = useRef(false);
  function finish(v: string | null) {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone(v);
  }
  return (
    <input
      autoFocus
      defaultValue={initial}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          finish(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finish(null);
        }
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
      className="mr-1 h-7 min-w-0 flex-1 rounded-md bg-white px-1.5 text-sm text-slate-900 ring-2 ring-indigo-500/60 focus:outline-none"
    />
  );
}

export default function TaskTree({
  scrollRef,
  onScroll,
  bottomInset,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  /** Height of the chart's horizontal scrollbar, so both panes scroll the same distance. */
  bottomInset: number;
}) {
  const api = useGantt();
  const {
    state,
    rows,
    doneSet,
    progress,
    parentIds,
    ranges,
    today,
    selectedId,
    setSelectedId,
    renamingId,
    setRenamingId,
    linkSourceId,
    setLinkSourceId,
    addDependency,
    addTask,
    addSubtask,
    addMilestone,
    toggleCollapse,
    toggleDone,
    updateTask,
    moveTask,
    openContextMenu,
    resetFilters,
    loadDemo,
  } = api;

  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; zone: DropZone } | null>(null);

  const selectedTask = state.tasks.find((t) => t.id === selectedId) ?? null;

  // Bring a newly selected row into view (keyboard navigation, dashboard,
  // chart clicks). A row may appear a render later (new task, expanded
  // parent), so the request waits until the row exists.
  const pendingScrollRef = useRef<string | null>(null);
  useEffect(() => {
    pendingScrollRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    const id = pendingScrollRef.current;
    if (!id) return;
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`);
    if (!el) return;
    pendingScrollRef.current = null;
    el.scrollIntoView({ block: 'nearest' });
  }, [selectedId, scrollRef, rows]);

  function handleRowClick(taskId: string) {
    if (linkSourceId) {
      if (linkSourceId !== taskId && addDependency(linkSourceId, taskId)) setSelectedId(taskId);
      setLinkSourceId(null);
      return;
    }
    setSelectedId(taskId);
  }

  function commitRename(id: string, value: string | null) {
    setRenamingId(null);
    if (value === null) return;
    const task = state.tasks.find((t) => t.id === id);
    const title = value.trim();
    if (task && title && title !== task.title) updateTask(id, { title });
  }

  // --- drag & drop ---
  function zoneFor(e: React.DragEvent, row: VisibleRow): DropZone {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientY - rect.top) / rect.height;
    if (row.task.milestone) return rel < 0.5 ? 'before' : 'after';
    return rel < 0.25 ? 'before' : rel > 0.75 ? 'after' : 'inside';
  }

  function handleDragOver(e: React.DragEvent, row: VisibleRow) {
    if (!dragId || row.task.id === dragId || isDescendant(state.tasks, dragId, row.task.id)) {
      if (drop) setDrop(null);
      return;
    }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const zone = zoneFor(e, row);
    if (drop?.id !== row.task.id || drop.zone !== zone) setDrop({ id: row.task.id, zone });
  }

  function handleDrop(e: React.DragEvent, row: VisibleRow) {
    e.preventDefault();
    const id = dragId;
    setDragId(null);
    setDrop(null);
    if (!id || id === row.task.id || isDescendant(state.tasks, id, row.task.id)) return;
    // Take the zone from the drop itself: the last dragover may not have rendered yet.
    const zone = zoneFor(e, row);
    const target = row.task;
    const parent = target.parentId ?? null;
    if (zone === 'inside') {
      moveTask(id, target.id, null);
    } else if (zone === 'before') {
      moveTask(id, parent, target.id);
    } else {
      const sibs = siblingsOf(state.tasks, target.id).filter((t) => t.id !== id);
      const next = sibs[sibs.findIndex((t) => t.id === target.id) + 1];
      moveTask(id, parent, next?.id ?? null);
    }
    setSelectedId(id);
  }

  const isEmpty = state.tasks.length === 0;

  return (
    <aside
      className="flex flex-shrink-0 flex-col border-r border-slate-200 bg-white"
      style={{ width: TREE_WIDTH }}
    >
      <header
        className="flex flex-shrink-0 items-center gap-1.5 border-b border-slate-200 bg-slate-50/70 px-3"
        style={{ height: HEADER_HEIGHT }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="text-sm font-semibold text-slate-800">Задачи</span>
          <span className="rounded-full bg-slate-200/70 px-1.5 py-px text-[11px] font-semibold tabular-nums text-slate-500">
            {state.tasks.length}
          </span>
        </div>
        <Button
          size="sm"
          variant="primary"
          icon={Plus}
          onClick={() => addTask({}, { rename: true })}
          title="Новая задача верхнего уровня"
        >
          Задача
        </Button>
        <Button
          size="sm"
          icon={CornerDownRight}
          disabled={!selectedTask || !!selectedTask.milestone}
          onClick={() => selectedId && addSubtask(selectedId, { rename: true })}
          title={
            !selectedTask
              ? 'Выберите задачу, чтобы добавить подзадачу'
              : selectedTask.milestone
                ? 'У вехи не может быть подзадач'
                : `Подзадача для «${selectedTask.title}»`
          }
        >
          Подзадача
        </Button>
        <Button
          size="sm"
          iconOnly
          icon={Diamond}
          onClick={() => addMilestone(selectedTask?.parentId ?? null)}
          title="Добавить веху"
          aria-label="Добавить веху"
        />
      </header>

      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="relative flex-1 overflow-y-auto overflow-x-hidden"
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null);
        }}
      >
        {isEmpty && (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-500 ring-1 ring-indigo-100">
              <ChartGantt size={24} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">Пока нет задач</p>
              <p className="mt-1 text-xs text-slate-400">
                Создайте первую задачу или откройте демо-проект, чтобы осмотреться.
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="primary" icon={Plus} onClick={() => addTask({}, { rename: true })}>
                Создать задачу
              </Button>
              <Button size="sm" icon={Sparkles} onClick={loadDemo}>
                Демо
              </Button>
            </div>
          </div>
        )}

        {!isEmpty && rows.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-slate-500">Нет задач под текущие фильтры.</p>
            <Button size="sm" icon={FunnelX} onClick={resetFilters}>
              Сбросить фильтры
            </Button>
          </div>
        )}

        {rows.map((row) => {
          const { task, depth, hasChildren } = row;
          const isSelected = task.id === selectedId;
          const isLinkSource = task.id === linkSourceId;
          const isParent = parentIds.has(task.id);
          const isDone = doneSet.has(task.id);
          const isRenaming = renamingId === task.id;
          const range = ranges.get(task.id);
          const overdue = !isDone && !!range && range.end < today;
          const prog = progress.get(task.id);
          const dropHere = drop?.id === task.id ? drop.zone : null;
          const teams = task.teams ?? [];
          const rowBg = isLinkSource
            ? 'bg-amber-50'
            : dropHere === 'inside'
              ? 'bg-indigo-100/70'
              : isSelected
                ? 'bg-indigo-50'
                : 'bg-white hover:bg-slate-50';
          // Hover actions sit on top of the row's right edge; fade into the row colour.
          const fade = isLinkSource ? '#fffbeb' : isSelected ? '#eef2ff' : '#f8fafc';

          return (
            <div
              key={task.id}
              data-row-id={task.id}
              draggable={!isRenaming}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', task.id);
                setDragId(task.id);
              }}
              onDragEnd={() => {
                setDragId(null);
                setDrop(null);
              }}
              onDragOver={(e) => handleDragOver(e, row)}
              onDrop={(e) => handleDrop(e, row)}
              onClick={() => handleRowClick(task.id)}
              onDoubleClick={() => setRenamingId(task.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                openContextMenu(task.id, e.clientX, e.clientY);
              }}
              className={`group relative flex items-center border-b border-slate-100 pr-2 text-sm transition-colors ${
                linkSourceId ? 'cursor-crosshair' : 'cursor-default'
              } ${rowBg} ${dragId === task.id ? 'opacity-40' : ''}`}
              style={{ height: ROW_HEIGHT, paddingLeft: 6 + depth * 18 }}
            >
              {task.stream && (
                <span
                  className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full"
                  style={{ background: colorForName(task.stream) }}
                  title={`Стрим: ${task.stream}`}
                />
              )}
              {isSelected && <span className="absolute inset-y-0 left-0 w-[2px] bg-indigo-500" />}
              {dropHere === 'before' && (
                <span
                  className="pointer-events-none absolute -top-px right-2 z-10 h-0.5 rounded-full bg-indigo-500"
                  style={{ left: 6 + depth * 18 }}
                />
              )}
              {dropHere === 'after' && (
                <span
                  className="pointer-events-none absolute -bottom-px right-2 z-10 h-0.5 rounded-full bg-indigo-500"
                  style={{ left: 6 + depth * 18 }}
                />
              )}

              {hasChildren ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleCollapse(task.id);
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className="mr-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                  title={task.collapsed ? 'Развернуть' : 'Свернуть'}
                >
                  <ChevronRight
                    size={14}
                    strokeWidth={2.25}
                    className={`transition-transform duration-150 ${task.collapsed ? '' : 'rotate-90'}`}
                  />
                </button>
              ) : (
                <span className="mr-0.5 w-5 flex-shrink-0" />
              )}

              {isParent ? (
                <span
                  className={`mr-2 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
                    isDone ? 'bg-emerald-500 text-white ring-emerald-500' : 'ring-slate-300'
                  }`}
                  style={
                    !isDone && prog && prog.done > 0
                      ? { background: `conic-gradient(#34d399 ${(prog.done / prog.total) * 360}deg, #fff 0)` }
                      : undefined
                  }
                  title={prog ? `Завершено подзадач: ${prog.done} из ${prog.total}` : undefined}
                >
                  {isDone && <Check size={10} strokeWidth={3.5} />}
                </span>
              ) : (
                <button
                  role="checkbox"
                  aria-checked={!!task.done}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleDone(task.id);
                  }}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={`mr-2 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full ring-1 ring-inset transition-colors ${
                    task.done
                      ? 'bg-emerald-500 text-white ring-emerald-500 hover:bg-emerald-600'
                      : 'bg-white ring-slate-300 hover:ring-emerald-500'
                  }`}
                  title={task.done ? 'Вернуть в работу' : 'Отметить завершённой'}
                >
                  {task.done && <Check size={10} strokeWidth={3.5} />}
                </button>
              )}

              {task.milestone && (
                <Diamond size={13} className="mr-1.5 flex-shrink-0 fill-amber-400 text-amber-500" />
              )}

              {isRenaming ? (
                <RenameInput initial={task.title} onDone={(v) => commitRename(task.id, v)} />
              ) : (
                <span
                  className={`min-w-0 flex-1 truncate ${
                    isDone
                      ? 'text-slate-400 line-through decoration-slate-300'
                      : isParent
                        ? 'font-semibold text-slate-800'
                        : isSelected
                          ? 'font-medium text-slate-900'
                          : 'text-slate-700'
                  }`}
                  title={task.title}
                >
                  {task.title}
                </span>
              )}

              {!isRenaming && (
                <span className="ml-1.5 flex flex-shrink-0 items-center gap-1">
                  {overdue && (
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" title="Просрочена" />
                  )}
                  {teams.slice(0, 2).map((team) => (
                    <TeamPill key={team} name={team} size="xs" />
                  ))}
                  {teams.length > 2 && (
                    <span className="text-[10px] font-semibold text-slate-400" title={teams.slice(2).join(', ')}>
                      +{teams.length - 2}
                    </span>
                  )}
                  {task.assignee && <Avatar name={task.assignee} size={20} />}
                </span>
              )}

              {!isRenaming && !linkSourceId && !dragId && (
                <span
                  className="absolute inset-y-0 right-0 hidden items-center gap-0.5 pr-1.5 pl-10 group-hover:flex"
                  style={{ background: `linear-gradient(to left, ${fade} 70%, transparent)` }}
                >
                  {!task.milestone && (
                    <Button
                      size="xs"
                      variant="ghost"
                      iconOnly
                      icon={Plus}
                      title="Добавить подзадачу"
                      onClick={(e) => {
                        e.stopPropagation();
                        addSubtask(task.id, { rename: true });
                      }}
                    />
                  )}
                  <Button
                    size="xs"
                    variant="ghost"
                    iconOnly
                    icon={Link2}
                    title="Связать: затем кликните по задаче-преемнику"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(task.id);
                      setLinkSourceId(task.id);
                    }}
                  />
                  <Button
                    size="xs"
                    variant="ghost"
                    iconOnly
                    icon={Ellipsis}
                    title="Ещё действия"
                    onClick={(e) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      openContextMenu(task.id, r.left, r.bottom + 4);
                    }}
                  />
                </span>
              )}
            </div>
          );
        })}

        {!isEmpty && (
          <button
            onClick={() => addTask({}, { rename: true })}
            className="flex w-full items-center gap-2 border-b border-dashed border-slate-200 px-3 text-sm text-slate-400 transition-colors hover:bg-slate-50 hover:text-indigo-600"
            style={{ height: ROW_HEIGHT }}
          >
            <Plus size={15} />
            Новая задача
          </button>
        )}
        <div style={{ height: bottomInset }} />
      </div>
    </aside>
  );
}
