import type { Task, Dependency, GanttState } from '../types';
import { collectDescendants } from '../lib/tree';

export type Action =
  | { type: 'ADD_TASK'; task: Task; afterId?: string | null }
  | { type: 'UPDATE_TASK'; id: string; patch: Partial<Task> }
  | { type: 'UPDATE_TASKS'; patches: Record<string, Partial<Task>> }
  | { type: 'DELETE_TASK'; id: string }
  /** Pure state transform, applied to the latest state (never a stale closure). */
  | { type: 'TRANSFORM'; fn: (s: GanttState) => GanttState }
  | { type: 'ADD_DEPENDENCY'; dependency: Dependency }
  | { type: 'DELETE_DEPENDENCY'; id: string }
  | { type: 'UPDATE_DEPENDENCY'; id: string; patch: Partial<Dependency> }
  | { type: 'SET_ZOOM'; dayWidth: number }
  | { type: 'LOAD_STATE'; state: GanttState }
  | { type: 'CLEAR' };

export function reducer(state: GanttState, action: Action): GanttState {
  switch (action.type) {
    case 'ADD_TASK': {
      const idx = action.afterId ? state.tasks.findIndex((t) => t.id === action.afterId) : -1;
      if (idx === -1) return { ...state, tasks: [...state.tasks, action.task] };
      // Insert after the whole subtree of `afterId` so the array stays tidy.
      const subtree = collectDescendants(state.tasks, action.afterId!);
      let insertAt = idx + 1;
      state.tasks.forEach((t, i) => {
        if (subtree.has(t.id)) insertAt = Math.max(insertAt, i + 1);
      });
      return {
        ...state,
        tasks: [...state.tasks.slice(0, insertAt), action.task, ...state.tasks.slice(insertAt)],
      };
    }
    case 'UPDATE_TASK':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)),
      };
    case 'UPDATE_TASKS':
      return {
        ...state,
        tasks: state.tasks.map((t) => (action.patches[t.id] ? { ...t, ...action.patches[t.id] } : t)),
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
    case 'TRANSFORM':
      return action.fn(state);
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

// --- undo/redo history ---

const HISTORY_LIMIT = 100;
const DEFAULT_COALESCE_MS = 1500;

export interface HistoryState {
  past: GanttState[];
  present: GanttState;
  future: GanttState[];
  lastKey: string | null;
  lastAt: number;
}

export interface Coalesce {
  key: string;
  /** Merge window in ms; Infinity keeps merging while the key stays the same (drags). */
  windowMs?: number;
}

export type HistoryAction =
  | { type: 'APPLY'; action: Action; record: boolean; coalesce?: Coalesce; at: number }
  | { type: 'UNDO' }
  | { type: 'REDO' };

/**
 * Zoom and collapse state are view preferences: stepping through history
 * must not flip them back and forth, so they are carried over from the
 * current state.
 */
function keepView(target: GanttState, current: GanttState): GanttState {
  const collapsed = new Map(current.tasks.map((t) => [t.id, t.collapsed]));
  return {
    ...target,
    dayWidth: current.dayWidth,
    tasks: target.tasks.map((t) =>
      collapsed.has(t.id) && collapsed.get(t.id) !== t.collapsed
        ? { ...t, collapsed: collapsed.get(t.id) }
        : t,
    ),
  };
}

export function historyReducer(h: HistoryState, a: HistoryAction): HistoryState {
  switch (a.type) {
    case 'UNDO': {
      if (h.past.length === 0) return h;
      const prev = h.past[h.past.length - 1];
      return {
        past: h.past.slice(0, -1),
        present: keepView(prev, h.present),
        future: [h.present, ...h.future],
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'REDO': {
      if (h.future.length === 0) return h;
      const [next, ...rest] = h.future;
      return {
        past: [...h.past, h.present],
        present: keepView(next, h.present),
        future: rest,
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'APPLY': {
      const next = reducer(h.present, a.action);
      if (next === h.present) return h;
      if (!a.record) return { ...h, present: next };
      const window = a.coalesce?.windowMs ?? DEFAULT_COALESCE_MS;
      if (a.coalesce && a.coalesce.key === h.lastKey && a.at - h.lastAt <= window) {
        return { ...h, present: next, future: [], lastAt: a.at };
      }
      return {
        past: [...h.past, h.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
        lastKey: a.coalesce?.key ?? null,
        lastAt: a.at,
      };
    }
    default:
      return h;
  }
}
