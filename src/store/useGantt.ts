import { createContext, useContext } from 'react';
import type { Task, Dependency, GanttState, DepType } from '../types';
import type { VisibleRow } from '../lib/tree';
import type { Progress, Range } from '../lib/scheduling';
import type { Coalesce } from './reducer';

export interface ContextMenuState {
  taskId: string;
  x: number;
  y: number;
}

export interface ToastState {
  id: number;
  message: string;
  tone: 'info' | 'error';
  /** The state the toast's "undo" returns to; undo is offered while it's on top of history. */
  undoAnchor?: GanttState;
}

export interface AddOptions {
  /** Insert right after this task (and its subtree) among its siblings. */
  afterId?: string | null;
  /** Put the new task straight into inline-rename mode. */
  rename?: boolean;
}

export interface Ctx {
  state: GanttState;

  // derived, computed once per state change
  rows: VisibleRow[];
  ranges: Map<string, Range>;
  doneSet: Set<string>;
  progress: Map<string, Progress>;
  parentIds: Set<string>;
  today: string;

  // selection & view
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  revealTask: (id: string) => void;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  linkSourceId: string | null;
  setLinkSourceId: (id: string | null) => void;
  showCriticalPath: boolean;
  setShowCriticalPath: (v: boolean) => void;
  assigneeFilter: string | null;
  setAssigneeFilter: (v: string | null) => void;
  teamFilter: string | null;
  setTeamFilter: (v: string | null) => void;
  hideClosed: boolean;
  setHideClosed: (v: boolean) => void;
  hasFilters: boolean;
  resetFilters: () => void;
  contextMenu: ContextMenuState | null;
  openContextMenu: (taskId: string, x: number, y: number) => void;
  closeContextMenu: () => void;
  todayRequest: number;
  requestToday: () => void;

  // tasks
  addTask: (patch?: Partial<Task>, opts?: AddOptions) => Task;
  addSubtask: (parentId: string, opts?: { selectChild?: boolean; rename?: boolean }) => Task | null;
  addMilestone: (parentId?: string | null) => Task;
  insertTaskAfter: (id: string) => Task | null;
  updateTask: (id: string, patch: Partial<Task>, coalesce?: Coalesce) => void;
  updateTasks: (patches: Record<string, Partial<Task>>, coalesce?: Coalesce) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => void;
  moveTask: (id: string, parentId: string | null, beforeId: string | null) => boolean;
  indentTask: (id: string) => boolean;
  outdentTask: (id: string) => boolean;
  moveTaskUp: (id: string) => boolean;
  moveTaskDown: (id: string) => boolean;
  toggleCollapse: (id: string) => void;
  setCollapsed: (id: string, collapsed: boolean) => void;
  toggleDone: (id: string) => void;

  // dependencies
  addDependency: (from: string, to: string, type?: DepType) => boolean;
  deleteDependency: (id: string) => void;
  updateDependency: (id: string, patch: Partial<Dependency>) => void;
  alignDependency: (id: string) => void;

  // project
  setZoom: (dayWidth: number) => void;
  loadDemo: () => void;
  clearAll: () => void;
  importProject: (newState: GanttState) => void;

  // history
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;

  // notifications
  toast: ToastState | null;
  canUndoToast: boolean;
  showToast: (message: string, opts?: { tone?: 'info' | 'error'; undoAnchor?: GanttState }) => void;
  dismissToast: () => void;
}

export const GanttReactContext = createContext<Ctx | null>(null);

export function useGantt(): Ctx {
  const ctx = useContext(GanttReactContext);
  if (!ctx) throw new Error('useGantt must be used within GanttProvider');
  return ctx;
}
