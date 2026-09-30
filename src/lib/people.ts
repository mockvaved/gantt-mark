import type { Task } from '../types';

/** Unique, trimmed, sorted list of assignees present in the tasks. */
export function collectAssignees(tasks: Task[]): string[] {
  const set = new Set<string>();
  for (const t of tasks) {
    const name = t.assignee?.trim();
    if (name) set.add(name);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** Unique, trimmed, sorted list of teams present across all tasks. */
export function collectTeams(tasks: Task[]): string[] {
  const set = new Set<string>();
  for (const t of tasks) {
    if (!t.teams) continue;
    for (const raw of t.teams) {
      const name = raw.trim();
      if (name) set.add(name);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export interface TaskFilters {
  assigneeFilter: string | null;
  teamFilter: string | null;
}

/** Whether a task passes the currently active assignee/team filters. */
export function matchesFilters(task: Task, { assigneeFilter, teamFilter }: TaskFilters): boolean {
  if (assigneeFilter && task.assignee !== assigneeFilter) return false;
  if (teamFilter && !task.teams?.includes(teamFilter)) return false;
  return true;
}

export function hasActiveFilters({ assigneeFilter, teamFilter }: TaskFilters): boolean {
  return !!assigneeFilter || !!teamFilter;
}

/** Unique, trimmed, sorted list of streams present in the tasks. */
export function collectStreams(tasks: Task[]): string[] {
  const set = new Set<string>();
  for (const t of tasks) {
    const name = t.stream?.trim();
    if (name) set.add(name);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
