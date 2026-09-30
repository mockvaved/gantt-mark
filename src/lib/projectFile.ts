import type { GanttState, Task, Dependency, DepType } from '../types';
import { todayISO } from './dateUtils';

const PROJECT_FILE_VERSION = 1;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEP_TYPES: DepType[] = ['FS', 'SS', 'FF', 'SF'];
export const DEFAULT_DAY_WIDTH = 32;

export function serializeProject(state: GanttState): string {
  return JSON.stringify({ version: PROJECT_FILE_VERSION, ...state }, null, 2);
}

/**
 * Turns untrusted JSON (a saved file or localStorage) into a valid state:
 * drops tasks without an id or proper dates, repairs reversed ranges,
 * detaches tasks whose parent is missing and drops dangling dependencies.
 */
export function sanitizeState(data: unknown): GanttState | null {
  if (!data || typeof data !== 'object') return null;
  const raw = data as { tasks?: unknown; dependencies?: unknown; dayWidth?: unknown };
  if (!Array.isArray(raw.tasks)) return null;

  const tasks: Task[] = [];
  const seen = new Set<string>();
  for (const t of raw.tasks as Partial<Task>[]) {
    if (!t || typeof t.id !== 'string' || seen.has(t.id)) continue;
    if (typeof t.start !== 'string' || !DATE_RE.test(t.start)) continue;
    const end = typeof t.end === 'string' && DATE_RE.test(t.end) && t.end >= t.start ? t.end : t.start;
    const teams = Array.isArray(t.teams)
      ? t.teams.filter((x): x is string => typeof x === 'string' && !!x.trim())
      : [];
    seen.add(t.id);
    tasks.push({
      ...t,
      id: t.id,
      title: typeof t.title === 'string' ? t.title : 'Без названия',
      start: t.start,
      end: t.milestone ? t.start : end,
      teams: teams.length > 0 ? teams : undefined,
    });
  }
  for (const t of tasks) {
    if (t.parentId && (!seen.has(t.parentId) || t.parentId === t.id)) t.parentId = null;
  }

  const dependencies: Dependency[] = Array.isArray(raw.dependencies)
    ? (raw.dependencies as Partial<Dependency>[]).filter(
        (d): d is Dependency =>
          !!d &&
          typeof d.id === 'string' &&
          typeof d.from === 'string' &&
          typeof d.to === 'string' &&
          seen.has(d.from) &&
          seen.has(d.to) &&
          DEP_TYPES.includes(d.type as DepType),
      )
    : [];

  return {
    tasks,
    dependencies,
    dayWidth: typeof raw.dayWidth === 'number' ? raw.dayWidth : DEFAULT_DAY_WIDTH,
  };
}

export function parseProjectFile(text: string): GanttState | null {
  try {
    return sanitizeState(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Triggers a browser download of the project as a .json file. */
export function downloadProject(state: GanttState): void {
  const blob = new Blob([serializeProject(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mark-gantt-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
