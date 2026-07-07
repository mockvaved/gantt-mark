import { useMemo, useRef, useState, useEffect, type RefObject } from 'react';
import { useGantt } from '../store/GanttContext';
import { visibleRows } from '../lib/tree';
import { computeEffectiveRanges, computeCriticalPath, type Range } from '../lib/scheduling';
import { addDays, diffDays, formatShort, formatDayNum, isWeekend, todayISO } from '../lib/dateUtils';
import { sprintsInRange, sprintNumberForDate, sprintStart, sprintEnd, SPRINT_LENGTH } from '../lib/sprints';
import { ROW_HEIGHT, SPRINT_ROW_HEIGHT, DAY_ROW_HEIGHT, colorForName } from '../lib/layout';
import type { Task } from '../types';

type DragMode = 'move' | 'resize-left' | 'resize-right' | 'create';

interface DragState {
  mode: DragMode;
  taskId?: string;
  startClientX: number;
  origStart: string;
  origEnd: string;
  anchorDay?: number;
  currentDay?: number;
  moved: boolean;
}

export default function GanttChart({
  scrollRef,
  onScroll,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  const api = useGantt();
  const { state, selectedId, setSelectedId, linkSourceId, setLinkSourceId, showCriticalPath, assigneeFilter } = api;

  const apiRef = useRef(api);
  apiRef.current = api;

  const rows = useMemo(
    () => visibleRows(state.tasks, assigneeFilter ? (t) => t.assignee === assigneeFilter : undefined),
    [state.tasks, assigneeFilter],
  );
  const byId = useMemo(() => new Map(state.tasks.map((t) => [t.id, t])), [state.tasks]);
  const ranges = useMemo(() => computeEffectiveRanges(state.tasks), [state.tasks]);
  const critical = useMemo(
    () => (showCriticalPath ? computeCriticalPath(state.tasks, state.dependencies, ranges) : new Set<string>()),
    [showCriticalPath, state.tasks, state.dependencies, ranges],
  );

  const dayWidth = state.dayWidth;

  const timelineStart = useMemo(() => {
    if (state.tasks.length === 0) {
      return sprintStart(sprintNumberForDate(todayISO()) - 1);
    }
    let min = '';
    for (const t of state.tasks) {
      const r = ranges.get(t.id)!;
      if (!min || r.start < min) min = r.start;
    }
    return sprintStart(sprintNumberForDate(min) - 1);
  }, [state.tasks, ranges]);

  const totalDays = useMemo(() => {
    if (state.tasks.length === 0) return SPRINT_LENGTH * 4;
    let max = '';
    for (const t of state.tasks) {
      const r = ranges.get(t.id)!;
      if (!max || r.end > max) max = r.end;
    }
    const endSprint = sprintNumberForDate(max) + 1;
    const end = sprintEnd(endSprint);
    return diffDays(timelineStart, end) + 1;
  }, [state.tasks, ranges, timelineStart]);

  const totalWidth = totalDays * dayWidth;
  const bodyHeight = (rows.length + 1) * ROW_HEIGHT;

  const days = useMemo(
    () => Array.from({ length: totalDays }, (_, i) => addDays(timelineStart, i)),
    [totalDays, timelineStart],
  );
  const sprints = useMemo(
    () => sprintsInRange(timelineStart, addDays(timelineStart, totalDays - 1)),
    [timelineStart, totalDays],
  );

  const live = useRef({ dayWidth, timelineStart });
  live.current = { dayWidth, timelineStart };

  const dragRef = useRef<DragState | null>(null);
  const [, forceTick] = useState(0);
  const [creating, setCreating] = useState<{ x1: number; x2: number } | null>(null);

  function rangeFor(id: string): Range {
    return ranges.get(id)!;
  }

  function xFor(dateISO: string): number {
    return diffDays(live.current.timelineStart, dateISO) * live.current.dayWidth;
  }

  // --- global drag handlers, attached once ---
  useEffect(() => {
    function onMove(e: MouseEvent) {
      const d = dragRef.current;
      if (!d) return;
      const dw = live.current.dayWidth;
      if (d.mode === 'create') {
        const el = scrollRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const dayIdx = Math.floor((e.clientX - rect.left + el.scrollLeft) / dw);
        d.currentDay = dayIdx;
        d.moved = true;
        setCreating({ x1: (d.anchorDay ?? 0) * dw, x2: (dayIdx + 1) * dw });
        return;
      }
      const deltaDays = Math.round((e.clientX - d.startClientX) / dw);
      if (deltaDays === (d as any)._lastDelta) return;
      (d as any)._lastDelta = deltaDays;
      if (deltaDays !== 0) d.moved = true;
      if (!d.taskId) return;
      if (d.mode === 'move') {
        apiRef.current.updateTask(d.taskId, {
          start: addDays(d.origStart, deltaDays),
          end: addDays(d.origEnd, deltaDays),
        });
      } else if (d.mode === 'resize-left') {
        let newStart = addDays(d.origStart, deltaDays);
        if (newStart > d.origEnd) newStart = d.origEnd;
        apiRef.current.updateTask(d.taskId, { start: newStart });
      } else if (d.mode === 'resize-right') {
        let newEnd = addDays(d.origEnd, deltaDays);
        if (newEnd < d.origStart) newEnd = d.origStart;
        apiRef.current.updateTask(d.taskId, { end: newEnd });
      }
    }

    function onUp() {
      const d = dragRef.current;
      if (d && d.mode === 'create') {
        const startDay = Math.min(d.anchorDay ?? 0, d.currentDay ?? d.anchorDay ?? 0);
        const endDay = Math.max(d.anchorDay ?? 0, d.currentDay ?? d.anchorDay ?? 0);
        const start = addDays(live.current.timelineStart, startDay);
        const end = addDays(live.current.timelineStart, endDay);
        apiRef.current.addTask({ start, end, parentId: null });
      }
      dragRef.current = null;
      setCreating(null);
      forceTick((n) => n + 1);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        apiRef.current.setLinkSourceId(null);
        dragRef.current = null;
        setCreating(null);
      }
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('keydown', onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleBarMouseDown(e: React.MouseEvent, task: Task, canDragMove: boolean) {
    e.stopPropagation();
    if (linkSourceId) {
      if (linkSourceId !== task.id) api.addDependency(linkSourceId, task.id);
      setLinkSourceId(null);
      return;
    }
    setSelectedId(task.id);
    if (!canDragMove) return;
    const r = rangeFor(task.id);
    dragRef.current = {
      mode: 'move',
      taskId: task.id,
      startClientX: e.clientX,
      origStart: r.start,
      origEnd: r.end,
      moved: false,
    };
  }

  function handleResizeMouseDown(e: React.MouseEvent, task: Task, edge: 'left' | 'right') {
    e.stopPropagation();
    setSelectedId(task.id);
    const r = rangeFor(task.id);
    dragRef.current = {
      mode: edge === 'left' ? 'resize-left' : 'resize-right',
      taskId: task.id,
      startClientX: e.clientX,
      origStart: r.start,
      origEnd: r.end,
      moved: false,
    };
  }

  function handleGhostMouseDown(e: React.MouseEvent) {
    e.stopPropagation();
    const el = scrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dayIdx = Math.floor((e.clientX - rect.left + el.scrollLeft) / dayWidth);
    dragRef.current = { mode: 'create', startClientX: e.clientX, origStart: '', origEnd: '', anchorDay: dayIdx, currentDay: dayIdx, moved: false };
    setCreating({ x1: dayIdx * dayWidth, x2: (dayIdx + 1) * dayWidth });
  }

  function handleBackgroundMouseDown() {
    if (linkSourceId) setLinkSourceId(null);
    else setSelectedId(null);
  }

  const rowIndexById = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => m.set(r.task.id, i));
    return m;
  }, [rows]);
  const parentById = useMemo(() => new Map(state.tasks.map((t) => [t.id, t.parentId ?? null])), [state.tasks]);

  function visibleIndexFor(taskId: string): number | null {
    let cur: string | null = taskId;
    while (cur) {
      if (rowIndexById.has(cur)) return rowIndexById.get(cur)!;
      cur = parentById.get(cur) ?? null;
    }
    return null;
  }

  function anchorX(taskId: string, side: 'start' | 'end'): number {
    const task = byId.get(taskId)!;
    const r = rangeFor(taskId);
    if (task.milestone) return xFor(r.start) + dayWidth / 2;
    return side === 'start' ? xFor(r.start) : xFor(addDays(r.end, 1));
  }

  const arrows = state.dependencies
    .map((dep) => {
      if (!byId.has(dep.from) || !byId.has(dep.to)) return null;
      const fromIdx = visibleIndexFor(dep.from);
      const toIdx = visibleIndexFor(dep.to);
      if (fromIdx === null || toIdx === null) return null;
      const fromSide: 'start' | 'end' = dep.type === 'FS' || dep.type === 'FF' ? 'end' : 'start';
      const toSide: 'start' | 'end' = dep.type === 'FS' || dep.type === 'SS' ? 'start' : 'end';
      const x1 = anchorX(dep.from, fromSide);
      const x2 = anchorX(dep.to, toSide);
      const y1 = fromIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
      const y2 = toIdx * ROW_HEIGHT + ROW_HEIGHT / 2;
      return { dep, x1, y1, x2, y2 };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  const todayX = xFor(todayISO());

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      onMouseDown={handleBackgroundMouseDown}
      className={`relative flex-1 overflow-auto bg-white ${linkSourceId ? 'cursor-crosshair' : ''}`}
    >
      <div style={{ width: totalWidth, minWidth: '100%' }}>
        <div className="sticky top-0 z-20 bg-white" style={{ width: totalWidth }}>
          <div className="flex border-b border-slate-200" style={{ height: SPRINT_ROW_HEIGHT }}>
            {sprints.map((s) => (
              <div
                key={s.n}
                className="flex flex-shrink-0 items-center justify-center border-r border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500"
                style={{ width: SPRINT_LENGTH * dayWidth }}
              >
                Спринт {s.n} · {formatShort(s.start)}–{formatShort(s.end)}
              </div>
            ))}
          </div>
          <div className="flex border-b border-slate-200" style={{ height: DAY_ROW_HEIGHT }}>
            {days.map((iso) => (
              <div
                key={iso}
                className={`flex flex-shrink-0 items-center justify-center border-r border-slate-100 text-[11px] ${
                  iso === todayISO()
                    ? 'bg-indigo-50 font-semibold text-indigo-600'
                    : isWeekend(iso)
                      ? 'bg-slate-50 text-slate-300'
                      : 'text-slate-400'
                }`}
                style={{ width: dayWidth }}
              >
                {formatDayNum(iso)}
              </div>
            ))}
          </div>
        </div>

        <div className="relative" style={{ width: totalWidth, height: bodyHeight }}>
          <div className="pointer-events-none absolute inset-0">
            {days.map((iso, i) =>
              isWeekend(iso) ? (
                <div
                  key={iso}
                  className="absolute top-0 bottom-0 bg-slate-50"
                  style={{ left: i * dayWidth, width: dayWidth }}
                />
              ) : null,
            )}
            {sprints.map((s) => (
              <div
                key={s.n}
                className="absolute top-0 bottom-0 w-px bg-slate-200"
                style={{ left: xFor(s.start) }}
              />
            ))}
            {todayX >= 0 && todayX <= totalWidth && (
              <div className="absolute top-0 bottom-0 w-px bg-indigo-400" style={{ left: todayX }} />
            )}
          </div>

          {rows.map((row, i) => (
            <div
              key={row.task.id}
              className={`absolute left-0 border-b border-slate-100 ${
                row.task.id === selectedId ? 'bg-indigo-50/50' : ''
              } ${row.task.id === linkSourceId ? 'bg-amber-50/60' : ''}`}
              style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT, width: totalWidth }}
            />
          ))}

          {rows.map((row, i) => {
            const task = row.task;
            const r = rangeFor(task.id);
            const y = i * ROW_HEIGHT;
            const isSelected = task.id === selectedId;
            const isCritical = critical.has(task.id);
            const canDragMove = !(task.rollup === 'auto' && row.hasChildren);

            if (task.milestone) {
              const cx = xFor(r.start) + dayWidth / 2;
              const size = 16;
              const color = task.done
                ? '#22c55e'
                : isCritical
                  ? '#f43f5e'
                  : task.stream
                    ? colorForName(task.stream)
                    : '#fbbf24';
              return (
                <div
                  key={task.id}
                  onMouseDown={(e) => handleBarMouseDown(e, task, true)}
                  className={`absolute cursor-pointer rounded-sm ${isSelected ? 'ring-2 ring-indigo-500' : ''} ${task.done ? 'opacity-70' : ''}`}
                  style={{
                    left: cx - size / 2,
                    top: y + ROW_HEIGHT / 2 - size / 2,
                    width: size,
                    height: size,
                    transform: 'rotate(45deg)',
                    background: color,
                  }}
                  title={`${task.title} — ${r.start}${task.stream ? ' · ' + task.stream : ''}${task.done ? ' · завершено' : ''}`}
                />
              );
            }

            const x1 = xFor(r.start);
            const x2 = xFor(addDays(r.end, 1));
            const isSummary = row.hasChildren;
            const width = Math.max(x2 - x1, 6);
            const barColor = task.done
              ? '#22c55e'
              : isCritical
                ? '#f43f5e'
                : task.stream
                  ? colorForName(task.stream)
                  : isSummary
                    ? '#475569'
                    : '#6366f1';

            return (
              <div
                key={task.id}
                onMouseDown={(e) => handleBarMouseDown(e, task, canDragMove)}
                className={`absolute flex items-center overflow-hidden rounded-md text-xs font-medium text-white shadow-sm select-none ${
                  canDragMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                } ${isSelected ? 'ring-2 ring-indigo-500 ring-offset-1' : ''} ${task.done ? 'opacity-70' : ''}`}
                style={{
                  left: x1,
                  width,
                  top: y + (isSummary ? ROW_HEIGHT / 2 - 7 : 7),
                  height: isSummary ? 14 : ROW_HEIGHT - 14,
                  background: barColor,
                }}
                title={`${task.title}: ${r.start} → ${r.end}${task.stream ? ' · ' + task.stream : ''}${task.done ? ' · завершено' : ''}`}
              >
                {canDragMove && (
                  <>
                    <div
                      onMouseDown={(e) => handleResizeMouseDown(e, task, 'left')}
                      className="absolute left-0 top-0 h-full w-2 cursor-ew-resize hover:bg-black/20"
                    />
                    <div
                      onMouseDown={(e) => handleResizeMouseDown(e, task, 'right')}
                      className="absolute right-0 top-0 h-full w-2 cursor-ew-resize hover:bg-black/20"
                    />
                  </>
                )}
                {!isSummary && (
                  <span className={`truncate px-2 ${task.done ? 'line-through' : ''}`}>
                    {task.done ? '✓ ' : ''}
                    {task.title}
                  </span>
                )}
              </div>
            );
          })}

          <div
            onMouseDown={handleGhostMouseDown}
            className="absolute left-0 flex cursor-crosshair items-center justify-center border-b border-dashed border-slate-300 text-xs text-slate-300 hover:bg-slate-50 hover:text-slate-400"
            style={{ top: rows.length * ROW_HEIGHT, height: ROW_HEIGHT, width: totalWidth }}
          >
            {!creating && '+ Перетащите, чтобы создать задачу'}
          </div>
          {creating && (
            <div
              className="absolute rounded-md border-2 border-dashed border-indigo-500 bg-indigo-300/40"
              style={{
                top: rows.length * ROW_HEIGHT + 6,
                height: ROW_HEIGHT - 12,
                left: Math.min(creating.x1, creating.x2),
                width: Math.abs(creating.x2 - creating.x1),
              }}
            />
          )}

          <svg className="pointer-events-none absolute inset-0" width={totalWidth} height={bodyHeight}>
            <defs>
              <marker id="arrow-gray" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#94a3b8" />
              </marker>
              <marker id="arrow-indigo" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#4f46e5" />
              </marker>
              <marker id="arrow-rose" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="#f43f5e" />
              </marker>
            </defs>
            {arrows.map(({ dep, x1, y1, x2, y2 }) => {
              const dx = Math.max(24, Math.abs(x2 - x1) * 0.35);
              const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const isHighlighted = selectedId && (dep.from === selectedId || dep.to === selectedId);
              const isCriticalEdge = showCriticalPath && critical.has(dep.from) && critical.has(dep.to);
              const stroke = isHighlighted ? '#4f46e5' : isCriticalEdge ? '#f43f5e' : '#94a3b8';
              const marker = isHighlighted ? 'arrow-indigo' : isCriticalEdge ? 'arrow-rose' : 'arrow-gray';
              const strokeWidth = isHighlighted || isCriticalEdge ? 2.5 : 1.5;
              return (
                <g key={dep.id}>
                  <path
                    d={path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={10}
                    style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                    onClick={() => api.deleteDependency(dep.id)}
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    markerEnd={`url(#${marker})`}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
