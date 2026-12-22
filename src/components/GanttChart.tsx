import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowRightLeft, Trash, WandSparkles } from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { computeCriticalPath, dependencyShift } from '../lib/scheduling';
import { collectDescendants } from '../lib/tree';
import { addDays, diffDays, formatShort, formatDayNum, parseISO } from '../lib/dateUtils';
import { sprintsInRange, sprintNumberForDate, sprintStart, sprintEnd, winterBreak } from '../lib/sprints';
import { calendarDay } from '../lib/workCalendar';
import { ROW_HEIGHT, SPRINT_ROW_HEIGHT, DAY_ROW_HEIGHT, MIN_DAY_WIDTH, MAX_DAY_WIDTH, colorForName } from '../lib/layout';
import { newId } from '../lib/id';
import type { DepType, Task } from '../types';
import Menu, { type MenuItem } from './ui/Menu';
import HoverCard from './HoverCard';

type DragMode = 'move' | 'resize-left' | 'resize-right' | 'create';

interface DragState {
  mode: DragMode;
  taskId?: string;
  startClientX: number;
  /** Stored dates at drag start: the task and, when moving, its whole subtree. */
  origins: Map<string, { start: string; end: string }>;
  anchorDay?: number;
  currentDay?: number;
  moved: boolean;
  lastDelta: number;
  /** History key: one drag = one undo step. */
  key: string;
}

const DEP_LABELS: Record<DepType, string> = {
  FS: 'Окончание → начало',
  SS: 'Начало → начало',
  FF: 'Окончание → окончание',
  SF: 'Начало → окончание',
};

const COLORS = {
  done: '#10b981',
  critical: '#f43f5e',
  summary: '#475569',
  task: '#6366f1',
  milestone: '#f59e0b',
  selected: '#4f46e5',
  overdue: '#f87171',
  link: '#f59e0b',
};

/** Rough text width for the 12px UI font, to decide whether a label fits inside its bar. */
function textWidth(s: string): number {
  return s.length * 6.4 + 18;
}

export default function GanttChart({
  scrollRef,
  onScroll,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  onScroll: () => void;
}) {
  const api = useGantt();
  const {
    state,
    rows,
    ranges,
    doneSet,
    progress,
    parentIds,
    today,
    selectedId,
    setSelectedId,
    linkSourceId,
    setLinkSourceId,
    showCriticalPath,
    contextMenu,
    todayRequest,
  } = api;

  const apiRef = useRef(api);
  apiRef.current = api;

  const byId = useMemo(() => new Map(state.tasks.map((t) => [t.id, t])), [state.tasks]);
  const critical = useMemo(
    () => (showCriticalPath ? computeCriticalPath(state.tasks, state.dependencies, ranges) : new Set<string>()),
    [showCriticalPath, state.tasks, state.dependencies, ranges],
  );

  const dayWidth = state.dayWidth;

  // The timeline always covers every task and today, padded by a sprint on both sides.
  const { timelineStart, timelineEnd, totalDays } = useMemo(() => {
    let min = today;
    let max = today;
    for (const r of ranges.values()) {
      if (r.start < min) min = r.start;
      if (r.end > max) max = r.end;
    }
    const start = sprintStart(sprintNumberForDate(min) - 1);
    const end = sprintEnd(sprintNumberForDate(max) + 1);
    return { timelineStart: start, timelineEnd: end, totalDays: diffDays(start, end) + 1 };
  }, [ranges, today]);

  const totalWidth = totalDays * dayWidth;
  const bodyHeight = (rows.length + 1) * ROW_HEIGHT;

  const days = useMemo(
    () => Array.from({ length: totalDays }, (_, i) => calendarDay(addDays(timelineStart, i))),
    [totalDays, timelineStart],
  );
  const sprints = useMemo(
    () => sprintsInRange(timelineStart, timelineEnd),
    [timelineStart, timelineEnd],
  );

  const live = useRef({ dayWidth, timelineStart });
  live.current = { dayWidth, timelineStart };

  const dragRef = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const [creating, setCreating] = useState<{ x1: number; x2: number } | null>(null);
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [depMenu, setDepMenu] = useState<{ depId: string; x: number; y: number } | null>(null);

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
        if (dayIdx !== d.anchorDay) d.moved = true;
        d.currentDay = dayIdx;
        const a = d.anchorDay ?? 0;
        setCreating({ x1: Math.min(a, dayIdx) * dw, x2: (Math.max(a, dayIdx) + 1) * dw });
        return;
      }
      const delta = Math.round((e.clientX - d.startClientX) / dw);
      if (delta === d.lastDelta || !d.taskId) return;
      d.lastDelta = delta;
      if (!d.moved) {
        d.moved = true;
        setDragging(true);
        setHover(null);
      }
      const coalesce = { key: d.key, windowMs: Infinity };
      const own = d.origins.get(d.taskId)!;
      if (d.mode === 'move') {
        const patches: Record<string, Partial<Task>> = {};
        for (const [id, o] of d.origins) {
          patches[id] = { start: addDays(o.start, delta), end: addDays(o.end, delta) };
        }
        apiRef.current.updateTasks(patches, coalesce);
      } else if (d.mode === 'resize-left') {
        const start = addDays(own.start, delta);
        apiRef.current.updateTask(d.taskId, { start: start > own.end ? own.end : start }, coalesce);
      } else if (d.mode === 'resize-right') {
        const end = addDays(own.end, delta);
        apiRef.current.updateTask(d.taskId, { end: end < own.start ? own.start : end }, coalesce);
      }
    }

    function onUp() {
      const d = dragRef.current;
      if (d && d.mode === 'create') {
        const a = d.anchorDay ?? 0;
        const c = d.currentDay ?? a;
        const start = addDays(live.current.timelineStart, Math.min(a, c));
        // A plain click creates a 3-day task; a drag uses the dragged span.
        const end = d.moved ? addDays(live.current.timelineStart, Math.max(a, c)) : addDays(start, 2);
        apiRef.current.addTask({ start, end, parentId: null }, { rename: true });
      }
      dragRef.current = null;
      setCreating(null);
      setDragging(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || !dragRef.current) return;
      // Cancel the drag: a moved drag is exactly one history step.
      if (dragRef.current.moved && dragRef.current.mode !== 'create') apiRef.current.undo();
      dragRef.current = null;
      setCreating(null);
      setDragging(false);
      e.stopPropagation();
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [scrollRef]);

  // --- Ctrl/⌘ + wheel zoom, anchored at the cursor ---
  const pendingAnchor = useRef<{ day: number; px: number } | null>(null);
  const zoomFloat = useRef(dayWidth);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onWheel(e: WheelEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const dw = live.current.dayWidth;
      if (Math.abs(zoomFloat.current - dw) >= 1) zoomFloat.current = dw;
      zoomFloat.current = Math.min(MAX_DAY_WIDTH, Math.max(MIN_DAY_WIDTH, zoomFloat.current * Math.exp(-e.deltaY * 0.0025)));
      const next = Math.round(zoomFloat.current);
      if (next === dw) return;
      const px = e.clientX - el!.getBoundingClientRect().left;
      pendingAnchor.current = { day: (el!.scrollLeft + px) / dw, px };
      apiRef.current.setZoom(next);
    }
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollRef]);

  // Keep the view steady when the zoom or the timeline origin changes.
  const prevView = useRef({ dayWidth, timelineStart });
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const prev = prevView.current;
    prevView.current = { dayWidth, timelineStart };
    if (!el) return;
    if (prev.dayWidth !== dayWidth) {
      const a = pendingAnchor.current ?? {
        day: (el.scrollLeft + el.clientWidth / 2) / prev.dayWidth,
        px: el.clientWidth / 2,
      };
      pendingAnchor.current = null;
      el.scrollLeft = a.day * dayWidth - a.px;
    } else if (prev.timelineStart !== timelineStart) {
      el.scrollLeft += diffDays(timelineStart, prev.timelineStart) * dayWidth;
    }
  }, [dayWidth, timelineStart, scrollRef]);

  // --- scrolling to today / to the selected task ---
  function scrollToDate(iso: string, behavior: ScrollBehavior) {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left: Math.max(0, xFor(iso) - el.clientWidth * 0.3), behavior });
  }

  useLayoutEffect(() => {
    scrollToDate(today, 'auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (todayRequest > 0) scrollToDate(today, 'smooth');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayRequest]);

  useEffect(() => {
    const el = scrollRef.current;
    const r = selectedId ? ranges.get(selectedId) : null;
    if (!el || !r || dragRef.current) return;
    const x1 = xFor(r.start);
    const x2 = xFor(addDays(r.end, 1));
    const left = el.scrollLeft;
    const right = left + el.clientWidth;
    if (x2 < left + 40 || x1 > right - 40) {
      el.scrollTo({ left: Math.max(0, x1 - el.clientWidth * 0.25), behavior: 'smooth' });
    }
    // Only when the selection changes, not on every edit of the task.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // --- mouse handlers ---
  function startDrag(e: React.MouseEvent, task: Task, mode: DragMode) {
    const origins = new Map<string, { start: string; end: string }>();
    const ids = mode === 'move' ? collectDescendants(state.tasks, task.id) : new Set([task.id]);
    for (const id of ids) {
      const t = byId.get(id);
      if (t) origins.set(id, { start: t.start, end: t.end });
    }
    dragRef.current = {
      mode,
      taskId: task.id,
      startClientX: e.clientX,
      origins,
      moved: false,
      lastDelta: 0,
      key: `drag:${newId()}`,
    };
  }

  function handleBarMouseDown(e: React.MouseEvent, task: Task) {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (linkSourceId) {
      if (linkSourceId !== task.id && api.addDependency(linkSourceId, task.id)) setSelectedId(task.id);
      setLinkSourceId(null);
      return;
    }
    setSelectedId(task.id);
    startDrag(e, task, 'move');
  }

  function handleResizeMouseDown(e: React.MouseEvent, task: Task, edge: 'left' | 'right') {
    if (e.button !== 0 || linkSourceId) return;
    e.stopPropagation();
    setSelectedId(task.id);
    startDrag(e, task, edge === 'left' ? 'resize-left' : 'resize-right');
  }

  function handleGhostMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const el = scrollRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dayIdx = Math.floor((e.clientX - rect.left + el.scrollLeft) / dayWidth);
    dragRef.current = {
      mode: 'create',
      startClientX: e.clientX,
      origins: new Map(),
      anchorDay: dayIdx,
      currentDay: dayIdx,
      moved: false,
      lastDelta: 0,
      key: '',
    };
    setCreating({ x1: dayIdx * dayWidth, x2: (dayIdx + 1) * dayWidth });
  }

  function handleBackgroundMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    // Ignore presses on the scrollbars themselves.
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    if (e.clientX - rect.left >= el.clientWidth || e.clientY - rect.top >= el.clientHeight) return;
    if (linkSourceId) setLinkSourceId(null);
    else setSelectedId(null);
  }

  function barHandlers(task: Task) {
    return {
      onMouseDown: (e: React.MouseEvent) => handleBarMouseDown(e, task),
      onDoubleClick: () => api.setRenamingId(task.id),
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setHover(null);
        api.openContextMenu(task.id, e.clientX, e.clientY);
      },
      // Only enter/leave touch chart state; the card follows the cursor on its own.
      onMouseEnter: (e: React.MouseEvent) => {
        if (!dragRef.current) setHover({ id: task.id, x: e.clientX, y: e.clientY });
      },
      onMouseLeave: () => setHover(null),
    };
  }

  // --- dependency arrows ---
  const rowIndexById = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => m.set(r.task.id, i));
    return m;
  }, [rows]);

  /**
   * Row an arrow should attach to: the task's own row, or — when a collapsed
   * group hides it — the nearest visible ancestor. Tasks hidden by filters
   * get no arrow at all.
   */
  function visibleIndexFor(taskId: string): number | null {
    if (rowIndexById.has(taskId)) return rowIndexById.get(taskId)!;
    let hiddenByCollapse = false;
    let cur = byId.get(taskId)?.parentId ?? null;
    while (cur) {
      const t = byId.get(cur);
      if (t?.collapsed) hiddenByCollapse = true;
      if (rowIndexById.has(cur)) return hiddenByCollapse ? rowIndexById.get(cur)! : null;
      cur = t?.parentId ?? null;
    }
    return null;
  }

  function anchorX(taskId: string, side: 'start' | 'end'): number {
    const task = byId.get(taskId)!;
    const r = ranges.get(taskId)!;
    if (task.milestone) return xFor(r.start) + dayWidth / 2 + (side === 'end' ? 8 : -8);
    return side === 'start' ? xFor(r.start) : xFor(addDays(r.end, 1));
  }

  const arrows = state.dependencies
    .map((dep) => {
      if (!byId.has(dep.from) || !byId.has(dep.to)) return null;
      const fromIdx = visibleIndexFor(dep.from);
      const toIdx = visibleIndexFor(dep.to);
      if (fromIdx === null || toIdx === null || fromIdx === toIdx) return null;
      const fromSide: 'start' | 'end' = dep.type === 'FS' || dep.type === 'FF' ? 'end' : 'start';
      const toSide: 'start' | 'end' = dep.type === 'FS' || dep.type === 'SS' ? 'start' : 'end';
      return {
        dep,
        x1: anchorX(dep.from, fromSide),
        x2: anchorX(dep.to, toSide),
        y1: fromIdx * ROW_HEIGHT + ROW_HEIGHT / 2,
        y2: toIdx * ROW_HEIGHT + ROW_HEIGHT / 2,
        fromSide,
        toSide,
        violated: dependencyShift(dep, byId, ranges) > 0,
      };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  /**
   * Orthogonal connector. It leaves the predecessor on the anchored side
   * (right of the end, left of the start) and enters the successor the same
   * way, detouring between the rows when the ends overlap.
   */
  function arrowPath(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    fromSide: 'start' | 'end',
    toSide: 'start' | 'end',
  ): string {
    const out = 10;
    const fromDir = fromSide === 'end' ? 1 : -1;
    const toDir = toSide === 'start' ? 1 : -1; // direction of travel into the successor
    const sx = x1 + fromDir * out;
    const ex = x2 - toDir * out;
    const midY = y1 + (y2 > y1 ? 1 : -1) * (ROW_HEIGHT / 2);
    if (fromDir === toDir) {
      // FS / SF: a single vertical run works when the entry point is ahead of the exit.
      if ((ex - sx) * fromDir >= 0) return `M ${x1} ${y1} H ${ex} V ${y2} H ${x2}`;
      return `M ${x1} ${y1} H ${sx} V ${midY} H ${ex} V ${y2} H ${x2}`;
    }
    // SS / FF: run along the outer side of both bars.
    const cx = fromDir === 1 ? Math.max(sx, ex) : Math.min(sx, ex);
    return `M ${x1} ${y1} H ${cx} V ${y2} H ${x2}`;
  }

  const todayX = xFor(today);
  const sparseDays = dayWidth < 22;
  const hoverTask = hover && !dragging && !contextMenu ? byId.get(hover.id) : undefined;
  const menuDep = depMenu ? state.dependencies.find((d) => d.id === depMenu.depId) : undefined;

  const depMenuItems: MenuItem[] = menuDep
    ? [
        {
          type: 'label',
          label: `${byId.get(menuDep.from)?.title ?? '?'} → ${byId.get(menuDep.to)?.title ?? '?'}`,
        },
        ...(Object.keys(DEP_LABELS) as DepType[]).map<MenuItem>((t) => ({
          label: `${t} · ${DEP_LABELS[t]}`,
          icon: ArrowRightLeft,
          checked: menuDep.type === t,
          onSelect: () => api.updateDependency(menuDep.id, { type: t }),
        })),
        { type: 'separator' },
        ...(dependencyShift(menuDep, byId, ranges) > 0
          ? [{ label: 'Сдвинуть преемника', icon: WandSparkles, onSelect: () => api.alignDependency(menuDep.id) } as MenuItem]
          : []),
        { label: 'Удалить связь', icon: Trash, danger: true, onSelect: () => api.deleteDependency(menuDep.id) },
      ]
    : [];

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      onMouseDown={handleBackgroundMouseDown}
      className={`relative flex-1 overflow-auto bg-white ${linkSourceId ? 'cursor-crosshair' : ''} ${dragging ? 'select-none' : ''}`}
    >
      <div style={{ width: totalWidth, minWidth: '100%' }}>
        {/* --- sticky timeline header --- */}
        <div className="sticky top-0 z-20 border-b border-slate-200 bg-white" style={{ width: totalWidth }}>
          <div className="relative bg-slate-100" style={{ height: SPRINT_ROW_HEIGHT }}>
            {timelineStart <= winterBreak.start && timelineEnd >= winterBreak.end && (
              <div
                className="absolute inset-y-0 flex items-center justify-center text-[11px] text-slate-500"
                style={{ left: xFor(winterBreak.start), width: (diffDays(winterBreak.start, winterBreak.end) + 1) * dayWidth }}
              >
                Каникулы
              </div>
            )}
            {sprints.map((s) => {
              const isCurrent = s.start <= today && today <= s.end;
              const width = (diffDays(s.start, s.end) + 1) * dayWidth;
              const dates = `${formatShort(s.start)} – ${formatShort(s.end)}`;
              return (
                <div
                  key={s.start}
                  title={`Спринт ${s.n} · ${dates}`}
                  className={`absolute inset-y-0 flex items-center gap-1.5 overflow-hidden border-r border-b border-slate-200 px-2 text-[11px] whitespace-nowrap ${
                    isCurrent ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-50 text-slate-500'
                  }`}
                  style={{ left: xFor(s.start), width }}
                >
                  <span className="font-semibold">{width >= 90 && 'Спринт '}{s.n}</span>
                  {width >= 190 && (
                    <span className={isCurrent ? 'text-indigo-400' : 'text-slate-400'}>{dates}</span>
                  )}
                  {isCurrent && width >= 240 && (
                    <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] font-semibold text-white">сейчас</span>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex" style={{ height: DAY_ROW_HEIGHT }}>
            {days.map(({ iso, dayOff, title }) => {
              const isToday = iso === today;
              const isMonday = parseISO(iso).getUTCDay() === 1;
              const show = isToday || !sparseDays || isMonday;
              return (
                <div
                  key={iso}
                  className={`flex flex-shrink-0 items-center justify-center text-[11px] tabular-nums ${
                    isMonday ? 'border-l border-slate-200' : ''
                  } ${dayOff ? 'bg-slate-50/80 text-slate-300' : 'text-slate-500'}`}
                  style={{ width: dayWidth }}
                  title={title}
                >
                  {show &&
                    (isToday ? (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1 font-semibold text-white">
                        {formatDayNum(iso)}
                      </span>
                    ) : (
                      formatDayNum(iso)
                    ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* --- body --- */}
        <div className="relative" style={{ width: totalWidth, height: bodyHeight }}>
          <div className="pointer-events-none absolute inset-0">
            {days.map(({ iso, dayOff }, i) =>
              dayOff ? (
                <div
                  key={iso}
                  className="absolute top-0 bottom-0 bg-slate-50/80"
                  style={{ left: i * dayWidth, width: dayWidth }}
                />
              ) : null,
            )}
            {sprints.map((s) => (
              <div key={s.start} className="absolute top-0 bottom-0 w-px bg-slate-200" style={{ left: xFor(s.start) }} />
            ))}
          </div>

          {rows.map((row, i) => (
            <div
              key={row.task.id}
              className={`absolute left-0 border-b border-slate-100 ${
                row.task.id === linkSourceId ? 'bg-amber-50/70' : row.task.id === selectedId ? 'bg-indigo-50/60' : ''
              }`}
              style={{ top: i * ROW_HEIGHT, height: ROW_HEIGHT, width: totalWidth }}
            />
          ))}

          {todayX >= 0 && todayX <= totalWidth && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-[5] w-0.5 rounded-full bg-indigo-500/70"
              style={{ left: todayX + dayWidth / 2 - 1 }}
            />
          )}

          {rows.map((row, i) => {
            const task = row.task;
            const r = ranges.get(task.id)!;
            const y = i * ROW_HEIGHT;
            const isSelected = task.id === selectedId;
            const isCritical = critical.has(task.id);
            const isDone = doneSet.has(task.id);
            const isParent = parentIds.has(task.id);
            const overdue = !isDone && r.end < today;
            const outline = isSelected
              ? `2px solid ${COLORS.selected}`
              : task.id === linkSourceId
                ? `2px solid ${COLORS.link}`
                : overdue
                  ? `2px solid ${COLORS.overdue}`
                  : undefined;

            if (task.milestone) {
              const cx = xFor(r.start) + dayWidth / 2;
              const size = 16;
              const color = isDone
                ? COLORS.done
                : isCritical
                  ? COLORS.critical
                  : task.stream
                    ? colorForName(task.stream)
                    : COLORS.milestone;
              return (
                <div key={task.id}>
                  <div
                    {...barHandlers(task)}
                    className="absolute z-10 cursor-grab rounded-[3px] shadow-sm active:cursor-grabbing"
                    style={{
                      left: cx - size / 2,
                      top: y + ROW_HEIGHT / 2 - size / 2,
                      width: size,
                      height: size,
                      transform: 'rotate(45deg)',
                      background: color,
                      outline,
                      outlineOffset: 2,
                    }}
                  />
                  <span
                    className={`pointer-events-none absolute z-10 truncate text-xs font-medium whitespace-nowrap ${
                      isDone ? 'text-slate-400 line-through' : 'text-slate-600'
                    }`}
                    style={{ left: cx + size / 2 + 8, top: y, lineHeight: `${ROW_HEIGHT}px`, maxWidth: 260 }}
                  >
                    {task.title}
                  </span>
                </div>
              );
            }

            const x1 = xFor(r.start);
            const x2 = xFor(addDays(r.end, 1));
            const width = Math.max(x2 - x1, 6);
            const canResize = !(task.rollup === 'auto' && isParent);

            if (isParent) {
              const prog = progress.get(task.id);
              const pct = prog ? prog.done / prog.total : 0;
              const color = isDone
                ? COLORS.done
                : isCritical
                  ? COLORS.critical
                  : task.stream
                    ? colorForName(task.stream)
                    : COLORS.summary;
              return (
                <div key={task.id}>
                  <div
                    {...barHandlers(task)}
                    className="absolute z-10 cursor-grab active:cursor-grabbing"
                    style={{ left: x1, width, top: y + ROW_HEIGHT / 2 - 7, height: 14 }}
                  >
                    <div
                      className="absolute inset-x-0 top-[3px] h-2 overflow-hidden rounded-full"
                      style={{ background: `${color}33`, outline, outlineOffset: 2 }}
                    >
                      <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: color }} />
                    </div>
                    {/* classic summary brackets */}
                    <span className="absolute top-[3px] left-0 h-[11px] w-1 rounded-b-sm" style={{ background: color }} />
                    <span className="absolute top-[3px] right-0 h-[11px] w-1 rounded-b-sm" style={{ background: color }} />
                    {canResize && (
                      <>
                        <div
                          onMouseDown={(e) => handleResizeMouseDown(e, task, 'left')}
                          className="absolute -left-1 top-0 h-full w-2.5 cursor-ew-resize"
                        />
                        <div
                          onMouseDown={(e) => handleResizeMouseDown(e, task, 'right')}
                          className="absolute -right-1 top-0 h-full w-2.5 cursor-ew-resize"
                        />
                      </>
                    )}
                  </div>
                  <span
                    className={`pointer-events-none absolute z-10 truncate text-xs font-semibold whitespace-nowrap ${
                      isDone ? 'text-slate-400' : 'text-slate-700'
                    }`}
                    style={{ left: x1 + width + 8, top: y, lineHeight: `${ROW_HEIGHT}px`, maxWidth: 280 }}
                  >
                    {task.title}
                    {prog && <span className="ml-1.5 font-medium text-slate-400">{Math.round(pct * 100)}%</span>}
                  </span>
                </div>
              );
            }

            const color = isDone
              ? COLORS.done
              : isCritical
                ? COLORS.critical
                : task.stream
                  ? colorForName(task.stream)
                  : COLORS.task;
            const labelInside = textWidth(task.title) <= width;
            return (
              <div key={task.id}>
                <div
                  {...barHandlers(task)}
                  className={`group/bar absolute z-10 flex cursor-grab items-center overflow-hidden rounded-md text-xs font-medium text-white select-none active:cursor-grabbing ${
                    isDone ? 'opacity-75' : ''
                  }`}
                  style={{
                    left: x1,
                    width,
                    top: y + 8,
                    height: ROW_HEIGHT - 16,
                    background: color,
                    boxShadow: 'inset 0 -1px 0 rgb(0 0 0 / 0.15), 0 1px 2px rgb(15 23 42 / 0.12)',
                    outline,
                    outlineOffset: 2,
                  }}
                >
                  {canResize && (
                    <>
                      <div
                        onMouseDown={(e) => handleResizeMouseDown(e, task, 'left')}
                        className="absolute left-0 top-0 z-10 h-full w-2 cursor-ew-resize rounded-l-md group-hover/bar:bg-black/15"
                      />
                      <div
                        onMouseDown={(e) => handleResizeMouseDown(e, task, 'right')}
                        className="absolute right-0 top-0 z-10 h-full w-2 cursor-ew-resize rounded-r-md group-hover/bar:bg-black/15"
                      />
                    </>
                  )}
                  {labelInside && (
                    <span className={`truncate px-2.5 ${isDone ? 'line-through decoration-white/60' : ''}`}>
                      {isDone ? '✓ ' : ''}
                      {task.title}
                    </span>
                  )}
                </div>
                {!labelInside && (
                  <span
                    className={`pointer-events-none absolute z-10 truncate text-xs font-medium whitespace-nowrap ${
                      isDone ? 'text-slate-400 line-through' : 'text-slate-600'
                    }`}
                    style={{ left: x1 + width + 8, top: y, lineHeight: `${ROW_HEIGHT}px`, maxWidth: 260 }}
                  >
                    {task.title}
                  </span>
                )}
              </div>
            );
          })}

          <div
            onMouseDown={handleGhostMouseDown}
            className="group/ghost absolute left-0 cursor-crosshair border-b border-dashed border-slate-200 hover:bg-indigo-50/40"
            style={{ top: rows.length * ROW_HEIGHT, height: ROW_HEIGHT, width: totalWidth }}
          >
            {!creating && (
              <span
                className="pointer-events-none sticky left-4 inline-block text-xs text-slate-300 group-hover/ghost:text-indigo-400"
                style={{ lineHeight: `${ROW_HEIGHT}px` }}
              >
                Кликните или протяните, чтобы создать задачу
              </span>
            )}
          </div>
          {creating && (
            <div
              className="pointer-events-none absolute rounded-md border-2 border-dashed border-indigo-500 bg-indigo-300/30"
              style={{
                top: rows.length * ROW_HEIGHT + 8,
                height: ROW_HEIGHT - 16,
                left: creating.x1,
                width: creating.x2 - creating.x1,
              }}
            />
          )}

          <svg className="pointer-events-none absolute inset-0 z-[15]" width={totalWidth} height={bodyHeight}>
            <defs>
              {(
                [
                  ['gray', '#94a3b8'],
                  ['indigo', COLORS.selected],
                  ['rose', COLORS.critical],
                  ['red', '#ef4444'],
                ] as const
              ).map(([name, fill]) => (
                <marker
                  key={name}
                  id={`arrow-${name}`}
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                  markerUnits="userSpaceOnUse"
                >
                  <path d="M0,0.5 L7.5,4 L0,7.5 Z" fill={fill} />
                </marker>
              ))}
            </defs>
            {arrows.map(({ dep, x1, y1, x2, y2, fromSide, toSide, violated }) => {
              const path = arrowPath(x1, y1, x2, y2, fromSide, toSide);
              const isHighlighted = selectedId && (dep.from === selectedId || dep.to === selectedId);
              const isCriticalEdge = showCriticalPath && critical.has(dep.from) && critical.has(dep.to);
              const [stroke, marker] = violated
                ? ['#ef4444', 'red']
                : isHighlighted
                  ? [COLORS.selected, 'indigo']
                  : isCriticalEdge
                    ? [COLORS.critical, 'rose']
                    : ['#94a3b8', 'gray'];
              return (
                <g key={dep.id}>
                  <path
                    d={path}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => setDepMenu({ depId: dep.id, x: e.clientX, y: e.clientY })}
                  >
                    <title>
                      {byId.get(dep.from)?.title} → {byId.get(dep.to)?.title} ({dep.type})
                      {violated ? ' — связь нарушена' : ''}
                    </title>
                  </path>
                  <path
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isHighlighted || isCriticalEdge || violated ? 2 : 1.5}
                    strokeDasharray={violated ? '5 4' : undefined}
                    strokeLinejoin="round"
                    markerEnd={`url(#arrow-${marker})`}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {hoverTask && hover && (
        <HoverCard
          task={hoverTask}
          range={ranges.get(hoverTask.id)!}
          isDone={doneSet.has(hoverTask.id)}
          progress={progress.get(hoverTask.id)}
          today={today}
          x={hover.x}
          y={hover.y}
        />
      )}
      {menuDep && depMenu && (
        <Menu items={depMenuItems} x={depMenu.x} y={depMenu.y} onClose={() => setDepMenu(null)} minWidth={260} />
      )}
    </div>
  );
}
