import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { Task, GanttState } from '../types';
import { newId } from '../lib/id';
import { todayISO, addDays } from '../lib/dateUtils';
import { buildDemo } from '../lib/demoData';
import { sanitizeState, DEFAULT_DAY_WIDTH } from '../lib/projectFile';
import { MIN_DAY_WIDTH, MAX_DAY_WIDTH } from '../lib/layout';
import { matchesFilters, hasActiveFilters } from '../lib/people';
import {
  computeEffectiveRanges,
  computeDoneSet,
  computeProgress,
  wouldCreateCycle,
  dependencyShift,
} from '../lib/scheduling';
import {
  visibleRows,
  collectDescendants,
  ancestorsOf,
  isDescendant,
  duplicateSubtree,
  moveTask as moveTaskIn,
  indentTask as indentTaskIn,
  outdentTask as outdentTaskIn,
  moveTaskUp as moveTaskUpIn,
  moveTaskDown as moveTaskDownIn,
} from '../lib/tree';
import { historyReducer, reducer, type Action, type Coalesce, type HistoryState } from './reducer';
import { GanttReactContext, type Ctx, type ContextMenuState, type ToastState } from './useGantt';

const STORAGE_KEY = 'gantt-editor-state-v1';

function loadInitial(): HistoryState {
  let present: GanttState = { tasks: [], dependencies: [], dayWidth: DEFAULT_DAY_WIDTH };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? sanitizeState(JSON.parse(raw)) : null;
    if (parsed) present = parsed;
  } catch {
    // ignore corrupt storage
  }
  return { past: [], present, future: [], lastKey: null, lastAt: 0 };
}

/** Adds a task after `afterId` (or last) and prepares its parent to show it. */
function withTask(s: GanttState, task: Task, afterId?: string | null): GanttState {
  const next = reducer(s, { type: 'ADD_TASK', task, afterId });
  if (!task.parentId) return next;
  const parentHadChildren = s.tasks.some((t) => t.parentId === task.parentId);
  return {
    ...next,
    tasks: next.tasks.map((t) =>
      t.id === task.parentId
        ? { ...t, collapsed: false, ...(parentHadChildren ? {} : { rollup: 'auto' as const }) }
        : t,
    ),
  };
}

type TreeOp = (tasks: Task[], id: string) => Task[] | null;

export function GanttProvider({ children }: { children: ReactNode }) {
  const [history, dispatch] = useReducer(historyReducer, undefined, loadInitial);
  const state = history.present;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [showCriticalPath, setShowCriticalPath] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState<string | null>(null);
  const [teamFilter, setTeamFilter] = useState<string | null>(null);
  const [hideClosed, setHideClosed] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [todayRequest, setTodayRequest] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const today = todayISO();

  // --- derived data ---
  const ranges = useMemo(() => computeEffectiveRanges(state.tasks), [state.tasks]);
  const doneSet = useMemo(() => computeDoneSet(state.tasks), [state.tasks]);
  const progress = useMemo(() => computeProgress(state.tasks, doneSet), [state.tasks, doneSet]);
  const parentIds = useMemo(
    () => new Set(state.tasks.map((t) => t.parentId).filter((p): p is string => !!p)),
    [state.tasks],
  );
  const rows = useMemo(() => {
    const filters = { assigneeFilter, teamFilter };
    const base = hideClosed ? state.tasks.filter((t) => !doneSet.has(t.id)) : state.tasks;
    return visibleRows(base, hasActiveFilters(filters) ? (t) => matchesFilters(t, filters) : undefined);
  }, [state.tasks, assigneeFilter, teamFilter, hideClosed, doneSet]);
  const hasFilters = !!assigneeFilter || !!teamFilter || hideClosed;

  // --- persistence (debounced; flushed when the page is closed) ---
  const latestRef = useRef(state);
  latestRef.current = state;
  useEffect(() => {
    const h = window.setTimeout(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(state)), 250);
    return () => window.clearTimeout(h);
  }, [state]);
  useEffect(() => {
    const flush = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(latestRef.current));
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  // Drop references to tasks that no longer exist (delete, undo, import...).
  useEffect(() => {
    const exists = (id: string | null) => !id || state.tasks.some((t) => t.id === id);
    if (!exists(selectedId)) setSelectedId(null);
    if (!exists(linkSourceId)) setLinkSourceId(null);
    if (!exists(renamingId)) setRenamingId(null);
    if (contextMenu && !exists(contextMenu.taskId)) setContextMenu(null);
  }, [state.tasks, selectedId, linkSourceId, renamingId, contextMenu]);

  function apply(action: Action, opts: { record?: boolean; coalesce?: Coalesce } = {}) {
    dispatch({
      type: 'APPLY',
      action,
      record: opts.record ?? true,
      coalesce: opts.coalesce,
      at: Date.now(),
    });
  }

  function transform(fn: (s: GanttState) => GanttState, record = true) {
    apply({ type: 'TRANSFORM', fn }, { record });
  }

  // --- notifications ---
  const showToast: Ctx['showToast'] = (message, opts = {}) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const tone = opts.tone ?? 'info';
    setToast({ id: Date.now(), message, tone, undoAnchor: opts.undoAnchor });
    toastTimerRef.current = window.setTimeout(() => setToast(null), tone === 'error' ? 3500 : 6000);
  };

  const dismissToast = () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  };

  const canUndoToast =
    !!toast?.undoAnchor && history.past[history.past.length - 1] === toast.undoAnchor;

  /** New tasks inherit the active people filter so they don't vanish right after creation. */
  function filterDefaults(): Partial<Task> {
    if (assigneeFilter) return { assignee: assigneeFilter };
    if (teamFilter) return { teams: [teamFilter] };
    return {};
  }

  function select(id: string, rename?: boolean) {
    setSelectedId(id);
    setRenamingId(rename ? id : null);
  }

  // --- tasks ---
  const addTask: Ctx['addTask'] = (patch = {}, opts = {}) => {
    const start = patch.start ?? today;
    const task: Task = {
      id: newId(),
      title: 'Новая задача',
      start,
      end: addDays(start, 3),
      parentId: null,
      rollup: 'free',
      ...filterDefaults(),
      ...patch,
    };
    transform((s) => withTask(s, task, opts.afterId));
    select(task.id, opts.rename);
    return task;
  };

  const addSubtask: Ctx['addSubtask'] = (parentId, opts = {}) => {
    const parent = state.tasks.find((t) => t.id === parentId);
    if (!parent) return null;
    if (parent.milestone) {
      showToast('У вехи не может быть подзадач', { tone: 'error' });
      return null;
    }
    const siblings = state.tasks.filter((t) => t.parentId === parentId);
    const start =
      siblings.length === 0
        ? (ranges.get(parentId)?.start ?? parent.start)
        : addDays(siblings.reduce((max, t) => (t.end > max ? t.end : max), siblings[0].end), 1);
    const task: Task = {
      id: newId(),
      title: 'Новая подзадача',
      start,
      end: addDays(start, 2),
      parentId,
      rollup: 'free',
      ...filterDefaults(),
    };
    transform((s) => withTask(s, task));
    // By default keep the parent selected so several subtasks can be added in a row.
    setSelectedId(opts.selectChild ? task.id : parentId);
    setRenamingId(opts.rename ? task.id : null);
    return task;
  };

  const addMilestone: Ctx['addMilestone'] = (parentId = null) => {
    const parent = parentId ? state.tasks.find((t) => t.id === parentId) : null;
    const realParent = parent && !parent.milestone ? parent.id : (parent?.parentId ?? null);
    const siblings = state.tasks.filter((t) => (t.parentId ?? null) === realParent);
    const start =
      siblings.length === 0 ? today : siblings.reduce((max, t) => (t.end > max ? t.end : max), siblings[0].end);
    const task: Task = {
      id: newId(),
      title: 'Веха',
      start,
      end: start,
      parentId: realParent,
      milestone: true,
    };
    transform((s) => withTask(s, task));
    select(task.id, true);
    return task;
  };

  const insertTaskAfter: Ctx['insertTaskAfter'] = (id) => {
    const ref = state.tasks.find((t) => t.id === id);
    if (!ref) return null;
    const refEnd = ranges.get(id)?.end ?? ref.end;
    const start = addDays(refEnd, 1);
    return addTask(
      { start, end: addDays(start, 2), parentId: ref.parentId ?? null },
      { afterId: id, rename: true },
    );
  };

  const updateTask: Ctx['updateTask'] = (id, patch, coalesce) =>
    apply({ type: 'UPDATE_TASK', id, patch }, { coalesce });

  const updateTasks: Ctx['updateTasks'] = (patches, coalesce) =>
    apply({ type: 'UPDATE_TASKS', patches }, { coalesce });

  const deleteTask: Ctx['deleteTask'] = (id) => {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    // Keep keyboard flow: select the next visible row (or the previous one).
    const idx = rows.findIndex((r) => r.task.id === id);
    const removed = collectDescendants(state.tasks, id);
    const neighbour =
      rows.slice(idx + 1).find((r) => !removed.has(r.task.id)) ??
      rows.slice(0, Math.max(idx, 0)).reverse().find((r) => !removed.has(r.task.id));
    apply({ type: 'DELETE_TASK', id });
    if (selectedId && removed.has(selectedId)) setSelectedId(neighbour?.task.id ?? null);
    const extra = removed.size > 1 ? ` вместе с подзадачами (${removed.size - 1})` : '';
    showToast(`Задача «${task.title}» удалена${extra}`, { undoAnchor: state });
  };

  const duplicateTask: Ctx['duplicateTask'] = (id) => {
    const size = collectDescendants(state.tasks, id).size;
    const ids = Array.from({ length: size + state.dependencies.length }, () => newId());
    transform((s) => {
      let i = 0;
      const res = duplicateSubtree(s.tasks, s.dependencies, id, () => ids[i++] ?? newId());
      return res ? { ...s, tasks: res.tasks, dependencies: res.dependencies } : s;
    });
    // The root is the first id handed out (collectDescendants starts with it).
    select(ids[0]);
  };

  function runTreeOp(op: TreeOp, id: string, failMessage?: string): boolean {
    if (!op(state.tasks, id)) {
      if (failMessage) showToast(failMessage, { tone: 'error' });
      return false;
    }
    transform((s) => {
      const tasks = op(s.tasks, id);
      return tasks ? { ...s, tasks } : s;
    });
    return true;
  }

  const moveTask: Ctx['moveTask'] = (id, parentId, beforeId) =>
    runTreeOp(
      (tasks, tid) => moveTaskIn(tasks, tid, parentId, beforeId),
      id,
      parentId && isDescendant(state.tasks, id, parentId)
        ? 'Нельзя переместить задачу внутрь её же подзадачи'
        : undefined,
    );
  const indentTask: Ctx['indentTask'] = (id) => runTreeOp(indentTaskIn, id);
  const outdentTask: Ctx['outdentTask'] = (id) => runTreeOp(outdentTaskIn, id);
  const moveTaskUp: Ctx['moveTaskUp'] = (id) => runTreeOp(moveTaskUpIn, id);
  const moveTaskDown: Ctx['moveTaskDown'] = (id) => runTreeOp(moveTaskDownIn, id);

  const setCollapsed: Ctx['setCollapsed'] = (id, collapsed) =>
    apply({ type: 'UPDATE_TASK', id, patch: { collapsed } }, { record: false });

  const toggleCollapse: Ctx['toggleCollapse'] = (id) => {
    const t = state.tasks.find((x) => x.id === id);
    if (t) setCollapsed(id, !t.collapsed);
  };

  const toggleDone: Ctx['toggleDone'] = (id) => {
    const t = state.tasks.find((x) => x.id === id);
    if (!t || parentIds.has(id)) return;
    updateTask(id, { done: !t.done });
  };

  const revealTask: Ctx['revealTask'] = (id) => {
    const collapsedAncestors = ancestorsOf(state.tasks, id).filter(
      (a) => state.tasks.find((t) => t.id === a)?.collapsed,
    );
    if (collapsedAncestors.length > 0) {
      apply(
        {
          type: 'UPDATE_TASKS',
          patches: Object.fromEntries(collapsedAncestors.map((a) => [a, { collapsed: false }])),
        },
        { record: false },
      );
    }
    select(id);
  };

  // --- dependencies ---
  const addDependency: Ctx['addDependency'] = (from, to, type = 'FS') => {
    if (from === to) return false;
    if (state.dependencies.some((d) => d.from === from && d.to === to)) {
      showToast('Такая связь уже есть', { tone: 'error' });
      return false;
    }
    if (isDescendant(state.tasks, from, to) || isDescendant(state.tasks, to, from)) {
      showToast('Нельзя связать задачу с её собственной подзадачей', { tone: 'error' });
      return false;
    }
    if (wouldCreateCycle(state.dependencies, from, to)) {
      showToast('Нельзя: связь замкнёт цикл зависимостей', { tone: 'error' });
      return false;
    }
    apply({ type: 'ADD_DEPENDENCY', dependency: { id: newId(), from, to, type } });
    return true;
  };

  const deleteDependency: Ctx['deleteDependency'] = (id) => {
    apply({ type: 'DELETE_DEPENDENCY', id });
    showToast('Связь удалена', { undoAnchor: state });
  };

  const updateDependency: Ctx['updateDependency'] = (id, patch) =>
    apply({ type: 'UPDATE_DEPENDENCY', id, patch });

  const alignDependency: Ctx['alignDependency'] = (id) => {
    const dep = state.dependencies.find((d) => d.id === id);
    if (!dep) return;
    const byId = new Map(state.tasks.map((t) => [t.id, t]));
    const days = dependencyShift(dep, byId, ranges);
    if (days <= 0) return;
    const patches: Record<string, Partial<Task>> = {};
    for (const tid of collectDescendants(state.tasks, dep.to)) {
      const t = byId.get(tid)!;
      patches[tid] = { start: addDays(t.start, days), end: addDays(t.end, days) };
    }
    updateTasks(patches);
    showToast(`«${byId.get(dep.to)?.title}» сдвинута на ${days} дн.`, { undoAnchor: state });
  };

  // --- project ---
  const setZoom: Ctx['setZoom'] = (dayWidth) =>
    apply(
      {
        type: 'SET_ZOOM',
        dayWidth: Math.round(Math.min(MAX_DAY_WIDTH, Math.max(MIN_DAY_WIDTH, dayWidth))),
      },
      { record: false },
    );

  function resetView() {
    setSelectedId(null);
    setLinkSourceId(null);
    setRenamingId(null);
    setContextMenu(null);
  }

  const loadDemo: Ctx['loadDemo'] = () => {
    const { tasks, dependencies } = buildDemo();
    apply({ type: 'LOAD_STATE', state: { tasks, dependencies, dayWidth: state.dayWidth } });
    resetView();
    setTodayRequest((n) => n + 1);
    if (state.tasks.length > 0) showToast('Загружен демо-проект', { undoAnchor: state });
  };

  const clearAll: Ctx['clearAll'] = () => {
    if (state.tasks.length === 0) return;
    apply({ type: 'CLEAR' });
    resetView();
    showToast('Все задачи удалены', { undoAnchor: state });
  };

  const importProject: Ctx['importProject'] = (newState) => {
    apply({ type: 'LOAD_STATE', state: newState });
    resetView();
    showToast(`Проект загружен из файла · задач: ${newState.tasks.length}`, { undoAnchor: state });
  };

  const value: Ctx = {
    state,
    rows,
    ranges,
    doneSet,
    progress,
    parentIds,
    today,

    selectedId,
    setSelectedId: (id) => {
      setSelectedId(id);
      if (id !== renamingId) setRenamingId(null);
    },
    revealTask,
    renamingId,
    setRenamingId,
    linkSourceId,
    setLinkSourceId,
    showCriticalPath,
    setShowCriticalPath,
    assigneeFilter,
    setAssigneeFilter,
    teamFilter,
    setTeamFilter,
    hideClosed,
    setHideClosed,
    hasFilters,
    resetFilters: () => {
      setAssigneeFilter(null);
      setTeamFilter(null);
      setHideClosed(false);
    },
    contextMenu,
    openContextMenu: (taskId, x, y) => {
      setSelectedId(taskId);
      setContextMenu({ taskId, x, y });
    },
    closeContextMenu: () => setContextMenu(null),
    todayRequest,
    requestToday: () => setTodayRequest((n) => n + 1),

    addTask,
    addSubtask,
    addMilestone,
    insertTaskAfter,
    updateTask,
    updateTasks,
    deleteTask,
    duplicateTask,
    moveTask,
    indentTask,
    outdentTask,
    moveTaskUp,
    moveTaskDown,
    toggleCollapse,
    setCollapsed,
    toggleDone,

    addDependency,
    deleteDependency,
    updateDependency,
    alignDependency,

    setZoom,
    loadDemo,
    clearAll,
    importProject,

    undo: () => {
      setRenamingId(null);
      dispatch({ type: 'UNDO' });
    },
    redo: () => {
      setRenamingId(null);
      dispatch({ type: 'REDO' });
    },
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,

    toast,
    canUndoToast,
    showToast,
    dismissToast,
  };

  return <GanttReactContext.Provider value={value}>{children}</GanttReactContext.Provider>;
}
