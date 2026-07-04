import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Task, Dependency, GanttState, DepType } from '../types';
import { newId } from '../lib/id';
import { todayISO, addDays } from '../lib/dateUtils';
import { buildDemo } from '../lib/demoData';

const STORAGE_KEY = 'gantt-editor-state-v1';

type Action =
  | { type: 'ADD_TASK'; task: Task }
  | { type: 'UPDATE_TASK'; id: string; patch: Partial<Task> }
  | { type: 'DELETE_TASK'; id: string }
  | { type: 'ADD_DEPENDENCY'; dependency: Dependency }
  | { type: 'DELETE_DEPENDENCY'; id: string }
  | { type: 'UPDATE_DEPENDENCY'; id: string; patch: Partial<Dependency> }
  | { type: 'SET_ZOOM'; dayWidth: number }
  | { type: 'LOAD_STATE'; state: GanttState }
  | { type: 'CLEAR' };

function collectDescendants(tasks: Task[], id: string): Set<string> {
  const set = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of tasks) {
      if (t.parentId && set.has(t.parentId) && !set.has(t.id)) {
        set.add(t.id);
        changed = true;
      }
    }
  }
  return set;
}

function reducer(state: GanttState, action: Action): GanttState {
  switch (action.type) {
    case 'ADD_TASK':
      return { ...state, tasks: [...state.tasks, action.task] };
    case 'UPDATE_TASK':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)),
      };
    case 'DELETE_TASK': {
      const toRemove = collectDescendants(state.tasks, action.id);
      return {
        ...state,
        tasks: state.tasks.filter((t) => !toRemove.has(t.id)),
        dependencies: state.dependencies.filter(
          (d) => !toRemove.has(d.from) && !toRemove.has(d.to),
        ),
      };
    }
    case 'ADD_DEPENDENCY':
      return { ...state, dependencies: [...state.dependencies, action.dependency] };
    case 'DELETE_DEPENDENCY':
      return { ...state, dependencies: state.dependencies.filter((d) => d.id !== action.id) };
    case 'UPDATE_DEPENDENCY':
      return {
        ...state,
        dependencies: state.dependencies.map((d) =>
          d.id === action.id ? { ...d, ...action.patch } : d,
        ),
      };
    case 'SET_ZOOM':
      return { ...state, dayWidth: action.dayWidth };
    case 'LOAD_STATE':
      return action.state;
    case 'CLEAR':
      return { tasks: [], dependencies: [], dayWidth: state.dayWidth };
    default:
      return state;
  }
}

function loadInitial(): GanttState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.tasks)) {
        return {
          tasks: parsed.tasks,
          dependencies: Array.isArray(parsed.dependencies) ? parsed.dependencies : [],
          dayWidth: typeof parsed.dayWidth === 'number' ? parsed.dayWidth : 32,
        };
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return { tasks: [], dependencies: [], dayWidth: 32 };
}

interface Ctx {
  state: GanttState;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  linkSourceId: string | null;
  setLinkSourceId: (id: string | null) => void;
  showCriticalPath: boolean;
  setShowCriticalPath: (v: boolean) => void;
  assigneeFilter: string | null;
  setAssigneeFilter: (v: string | null) => void;
  addTask: (patch?: Partial<Task>) => Task;
  addSubtask: (parentId: string) => Task | null;
  addMilestone: (parentId?: string | null) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  toggleCollapse: (id: string) => void;
  addDependency: (from: string, to: string, type?: DepType) => void;
  deleteDependency: (id: string) => void;
  updateDependency: (id: string, patch: Partial<Dependency>) => void;
  setZoom: (dayWidth: number) => void;
  loadDemo: () => void;
  clearAll: () => void;
  importProject: (newState: GanttState) => void;
  undoMessage: string | null;
  performUndo: () => void;
  dismissUndo: () => void;
}

const GanttReactContext = createContext<Ctx | null>(null);

export function GanttProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitial);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [linkSourceId, setLinkSourceId] = useState<string | null>(null);
  const [showCriticalPath, setShowCriticalPath] = useState(false);
  const [assigneeFilter, setAssigneeFilter] = useState<string | null>(null);
  const [undoInfo, setUndoInfo] = useState<{ message: string; snapshot: GanttState } | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  function showUndo(message: string, snapshot: GanttState) {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoInfo({ message, snapshot });
    undoTimerRef.current = window.setTimeout(() => setUndoInfo(null), 6000);
  }

  const performUndo: Ctx['performUndo'] = () => {
    if (undoInfo) dispatch({ type: 'LOAD_STATE', state: undoInfo.snapshot });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoInfo(null);
  };

  const dismissUndo: Ctx['dismissUndo'] = () => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoInfo(null);
  };

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  // Deselect if the selected/linking task disappears (e.g. after delete).
  useEffect(() => {
    if (selectedId && !state.tasks.some((t) => t.id === selectedId)) {
      setSelectedId(null);
    }
    if (linkSourceId && !state.tasks.some((t) => t.id === linkSourceId)) {
      setLinkSourceId(null);
    }
  }, [state.tasks, selectedId, linkSourceId]);

  function lastSiblingEnd(parentId: string | null): string {
    const siblings = state.tasks.filter((t) => (t.parentId ?? null) === parentId);
    if (siblings.length === 0) return todayISO();
    return siblings.reduce((max, t) => (t.end > max ? t.end : max), siblings[0].end);
  }

  const addTask: Ctx['addTask'] = (patch) => {
    const start = patch?.start ?? todayISO();
    const task: Task = {
      id: newId(),
      title: patch?.title ?? 'Новая задача',
      start,
      end: patch?.end ?? addDays(start, 3),
      parentId: patch?.parentId ?? null,
      rollup: 'free',
      ...patch,
    };
    dispatch({ type: 'ADD_TASK', task });
    setSelectedId(task.id);
    return task;
  };

  const addSubtask: Ctx['addSubtask'] = (parentId) => {
    const parent = state.tasks.find((t) => t.id === parentId);
    if (!parent) return null;
    const isFirstChild = !state.tasks.some((t) => t.parentId === parentId);
    const start = lastSiblingEnd(parentId) === todayISO() ? parent.start : lastSiblingEnd(parentId);
    const task: Task = {
      id: newId(),
      title: 'Новая подзадача',
      start,
      end: addDays(start, 2),
      parentId,
      rollup: 'free',
    };
    dispatch({ type: 'ADD_TASK', task });
    // A task's period should follow its subtasks by default as soon as it gets its first one.
    if (isFirstChild) {
      dispatch({ type: 'UPDATE_TASK', id: parent.id, patch: { rollup: 'auto' } });
    }
    setSelectedId(task.id);
    return task;
  };

  const addMilestone: Ctx['addMilestone'] = (parentId = null) => {
    const start = lastSiblingEnd(parentId ?? null);
    const task: Task = {
      id: newId(),
      title: 'Веха',
      start,
      end: start,
      parentId: parentId ?? null,
      milestone: true,
    };
    dispatch({ type: 'ADD_TASK', task });
    setSelectedId(task.id);
    return task;
  };

  const updateTask: Ctx['updateTask'] = (id, patch) => dispatch({ type: 'UPDATE_TASK', id, patch });

  const deleteTask: Ctx['deleteTask'] = (id) => {
    const task = state.tasks.find((t) => t.id === id);
    const snapshot = state;
    dispatch({ type: 'DELETE_TASK', id });
    showUndo(`Задача «${task?.title ?? ''}» удалена`, snapshot);
  };

  const toggleCollapse: Ctx['toggleCollapse'] = (id) => {
    const t = state.tasks.find((t) => t.id === id);
    if (t) dispatch({ type: 'UPDATE_TASK', id, patch: { collapsed: !t.collapsed } });
  };

  const addDependency: Ctx['addDependency'] = (from, to, type = 'FS') => {
    if (from === to) return;
    const exists = state.dependencies.some((d) => d.from === from && d.to === to && d.type === type);
    if (exists) return;
    dispatch({ type: 'ADD_DEPENDENCY', dependency: { id: newId(), from, to, type } });
  };

  const deleteDependency: Ctx['deleteDependency'] = (id) => {
    const snapshot = state;
    dispatch({ type: 'DELETE_DEPENDENCY', id });
    showUndo('Связь удалена', snapshot);
  };

  const updateDependency: Ctx['updateDependency'] = (id, patch) =>
    dispatch({ type: 'UPDATE_DEPENDENCY', id, patch });

  const setZoom: Ctx['setZoom'] = (dayWidth) =>
    dispatch({ type: 'SET_ZOOM', dayWidth: Math.min(80, Math.max(14, dayWidth)) });

  const loadDemo: Ctx['loadDemo'] = () => {
    const snapshot = state;
    const { tasks, dependencies } = buildDemo();
    dispatch({ type: 'LOAD_STATE', state: { tasks, dependencies, dayWidth: state.dayWidth } });
    setSelectedId(null);
    setLinkSourceId(null);
    if (snapshot.tasks.length > 0) showUndo('Загружены демо-данные', snapshot);
  };

  const clearAll: Ctx['clearAll'] = () => {
    const snapshot = state;
    dispatch({ type: 'CLEAR' });
    setSelectedId(null);
    setLinkSourceId(null);
    if (snapshot.tasks.length > 0) showUndo('Все задачи удалены', snapshot);
  };

  const importProject: Ctx['importProject'] = (newState) => {
    const snapshot = state;
    dispatch({ type: 'LOAD_STATE', state: newState });
    setSelectedId(null);
    setLinkSourceId(null);
    showUndo('Проект импортирован из файла', snapshot);
  };

  const value: Ctx = {
    state,
    selectedId,
    setSelectedId,
    linkSourceId,
    setLinkSourceId,
    showCriticalPath,
    setShowCriticalPath,
    assigneeFilter,
    setAssigneeFilter,
    addTask,
    addSubtask,
    addMilestone,
    updateTask,
    deleteTask,
    toggleCollapse,
    addDependency,
    deleteDependency,
    updateDependency,
    setZoom,
    loadDemo,
    clearAll,
    importProject,
    undoMessage: undoInfo?.message ?? null,
    performUndo,
    dismissUndo,
  };

  return <GanttReactContext.Provider value={value}>{children}</GanttReactContext.Provider>;
}

export function useGantt(): Ctx {
  const ctx = useContext(GanttReactContext);
  if (!ctx) throw new Error('useGantt must be used within GanttProvider');
  return ctx;
}
