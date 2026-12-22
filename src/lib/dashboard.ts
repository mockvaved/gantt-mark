import type { Task } from '../types';
import type { Range } from './scheduling';
import { sprintPeriods, type SprintInfo } from './sprints';

export type BoardMode = 'all' | 'teams' | 'people';
export type OwnerKind = 'team' | 'person' | 'none';

export interface BoardEntry {
  task: Task;
  range: Range;
  parentTitle?: string;
  hasChildren: boolean;
  overdue: boolean;
}

export interface BoardGroup {
  kind: OwnerKind;
  name: string;
  entries: BoardEntry[];
}

export interface BoardColumn {
  n: number;
  periods: SprintInfo[];
  isCurrent: boolean;
  groups: BoardGroup[];
  total: number;
  overdue: number;
}

const KIND_ORDER: Record<OwnerKind, number> = { team: 0, person: 1, none: 2 };

/**
 * Lays out open tasks per sprint, grouped by who owns them: each team of a
 * task, or its assignee. Owner-less leaf tasks go to a trailing
 * "no assignee" group in the "all" mode; owner-less parents are just
 * containers and are skipped.
 */
export function buildSprintBoard(
  tasks: Task[],
  ranges: Map<string, Range>,
  doneSet: Set<string>,
  sprintNumbers: number[],
  currentSprint: number,
  mode: BoardMode,
  today: string,
): BoardColumn[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const parentIds = new Set(tasks.map((t) => t.parentId).filter((p): p is string => !!p));

  return sprintNumbers.map((n) => {
    const periods = sprintPeriods(n);
    const groups = new Map<string, BoardGroup>();
    const counted = new Set<string>();
    let overdue = 0;

    function push(kind: OwnerKind, name: string, entry: BoardEntry) {
      const key = `${kind}:${name}`;
      if (!groups.has(key)) groups.set(key, { kind, name, entries: [] });
      groups.get(key)!.entries.push(entry);
      if (!counted.has(entry.task.id)) {
        counted.add(entry.task.id);
        if (entry.overdue) overdue++;
      }
    }

    for (const task of tasks) {
      if (doneSet.has(task.id)) continue;
      const range = ranges.get(task.id);
      if (!range || !periods.some((p) => range.start <= p.end && range.end >= p.start)) continue;

      const hasChildren = parentIds.has(task.id);
      const entry: BoardEntry = {
        task,
        range,
        parentTitle: task.parentId ? byId.get(task.parentId)?.title : undefined,
        hasChildren,
        overdue: range.end < today,
      };
      const teams = (task.teams ?? []).map((t) => t.trim()).filter(Boolean);
      const assignee = task.assignee?.trim();

      if (mode !== 'people') for (const team of teams) push('team', team, entry);
      if (mode !== 'teams' && assignee) push('person', assignee, entry);
      if (mode === 'all' && teams.length === 0 && !assignee && !hasChildren) {
        push('none', 'Без исполнителя', entry);
      }
    }

    const sorted = [...groups.values()].sort(
      (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.name.localeCompare(b.name),
    );
    for (const g of sorted) g.entries.sort((a, b) => a.range.end.localeCompare(b.range.end));

    return {
      n,
      periods,
      isCurrent: n === currentSprint && periods.some((p) => p.start <= today && today <= p.end),
      groups: sorted,
      total: counted.size,
      overdue,
    };
  });
}
