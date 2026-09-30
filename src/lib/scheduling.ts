import type { Task, Dependency } from '../types';
import { addDays, diffDays } from './dateUtils';

export interface Range {
  start: string;
  end: string;
}

export function buildChildrenMap(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.parentId ?? '__root__';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(t);
  }
  return map;
}

/**
 * Resolves the rendered start/end of every task. Tasks with rollup === 'auto'
 * and at least one child derive their range from the min/max of their
 * (recursively resolved) children; everything else uses its own stored dates.
 */
export function computeEffectiveRanges(tasks: Task[]): Map<string, Range> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = buildChildrenMap(tasks);
  const memo = new Map<string, Range>();
  const visiting = new Set<string>();

  function resolve(id: string): Range {
    const cached = memo.get(id);
    if (cached) return cached;
    const task = byId.get(id);
    if (!task) return { start: '2026-01-01', end: '2026-01-01' };
    // Guard against accidental cycles in parentId chains.
    if (visiting.has(id)) return { start: task.start, end: task.end };
    visiting.add(id);

    const kids = children.get(id) ?? [];
    let range: Range;
    if (task.rollup === 'auto' && kids.length > 0) {
      let start: string | null = null;
      let end: string | null = null;
      for (const k of kids) {
        const r = resolve(k.id);
        if (start === null || r.start < start) start = r.start;
        if (end === null || r.end > end) end = r.end;
      }
      range = { start: start!, end: end! };
    } else {
      range = { start: task.start, end: task.end };
    }
    visiting.delete(id);
    memo.set(id, range);
    return range;
  }

  for (const t of tasks) resolve(t.id);
  return memo;
}

/**
 * Marks a task (and, transitively, its ancestors) as "done" when appropriate:
 * a leaf is done when its own `done` flag is set; a parent with children is
 * done only when every child is done. Returns the set of done task ids.
 */
export function computeDoneSet(tasks: Task[]): Set<string> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = buildChildrenMap(tasks);
  const done = new Set<string>();
  const visiting = new Set<string>();

  function resolve(id: string): boolean {
    if (done.has(id)) return true;
    const task = byId.get(id);
    if (!task) return false;
    if (visiting.has(id)) return !!task.done; // guard against parentId cycles
    visiting.add(id);

    const kids = children.get(id) ?? [];
    const isDone =
      kids.length > 0 ? kids.every((k) => resolve(k.id)) : !!task.done;

    visiting.delete(id);
    if (isDone) done.add(id);
    return isDone;
  }

  for (const t of tasks) resolve(t.id);
  return done;
}

/**
 * Simplified critical-path method supporting FS/SS/FF/SF dependency types.
 * Returns the set of *leaf* task ids that lie on the longest dependency chain
 * (zero slack and connected to the dependency graph). Isolated tasks and
 * summary (parent) tasks are excluded, so the highlight reflects a real chain.
 * Returns an empty set if the dependency graph contains a cycle.
 */
export function computeCriticalPath(
  tasks: Task[],
  deps: Dependency[],
  ranges: Map<string, Range>,
): Set<string> {
  if (tasks.length === 0) return new Set();
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const children = buildChildrenMap(tasks);
  const duration = (id: string) => {
    const r = ranges.get(id)!;
    return diffDays(r.start, r.end);
  };

  const outgoing = new Map<string, Dependency[]>();
  const incoming = new Map<string, Dependency[]>();
  for (const d of deps) {
    if (!byId.has(d.from) || !byId.has(d.to) || d.from === d.to) continue;
    if (!outgoing.has(d.from)) outgoing.set(d.from, []);
    outgoing.get(d.from)!.push(d);
    if (!incoming.has(d.to)) incoming.set(d.to, []);
    incoming.get(d.to)!.push(d);
  }

  // Only tasks that actually participate in a dependency form the "chain".
  const inGraph = new Set<string>([...outgoing.keys(), ...incoming.keys()]);
  if (inGraph.size === 0) return new Set();

  const indeg = new Map<string, number>();
  for (const t of tasks) indeg.set(t.id, (incoming.get(t.id) ?? []).length);
  const queue: string[] = tasks.filter((t) => indeg.get(t.id) === 0).map((t) => t.id);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const d of outgoing.get(id) ?? []) {
      indeg.set(d.to, indeg.get(d.to)! - 1);
      if (indeg.get(d.to) === 0) queue.push(d.to);
    }
  }
  if (order.length !== tasks.length) return new Set(); // cycle: skip

  const anchor = ranges.get(tasks[0].id)!.start;
  const toIdx = (iso: string) => diffDays(anchor, iso);

  const ES = new Map<string, number>();
  for (const id of order) {
    let es = toIdx(ranges.get(id)!.start);
    for (const d of incoming.get(id) ?? []) {
      const predES = ES.get(d.from)!;
      const predEE = predES + duration(d.from);
      const dur = duration(id);
      if (d.type === 'FS') es = Math.max(es, predEE);
      else if (d.type === 'SS') es = Math.max(es, predES);
      else if (d.type === 'FF') es = Math.max(es, predEE - dur);
      else if (d.type === 'SF') es = Math.max(es, predES - dur);
    }
    ES.set(id, es);
  }
  const EE = new Map<string, number>();
  for (const id of order) EE.set(id, ES.get(id)! + duration(id));

  // Anchor the project end to the connected dependency graph only, so an
  // unrelated late task cannot inflate the horizon and hide the real chain.
  const projectEnd = Math.max(...order.filter((id) => inGraph.has(id)).map((id) => EE.get(id)!));

  const LE = new Map<string, number>();
  const LS = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const dur = duration(id);
    const succs = outgoing.get(id) ?? [];
    let le = projectEnd;
    if (succs.length > 0) {
      le = Math.min(
        ...succs.map((d) => {
          const succLS = LS.get(d.to)!;
          const succLE = LE.get(d.to)!;
          if (d.type === 'FS') return succLS;
          if (d.type === 'SS') return succLS + dur;
          if (d.type === 'FF') return succLE;
          return succLE + dur; // SF
        }),
      );
    }
    LE.set(id, le);
    LS.set(id, le - dur);
  }

  const critical = new Set<string>();
  for (const id of order) {
    const isLeaf = (children.get(id) ?? []).length === 0;
    if (inGraph.has(id) && isLeaf && LS.get(id)! - ES.get(id)! <= 0) critical.add(id);
  }
  return critical;
}

/** Whether adding `from → to` would close a loop in the dependency graph. */
export function wouldCreateCycle(deps: Dependency[], from: string, to: string): boolean {
  if (from === to) return true;
  const outgoing = new Map<string, string[]>();
  for (const d of deps) {
    if (!outgoing.has(d.from)) outgoing.set(d.from, []);
    outgoing.get(d.from)!.push(d.to);
  }
  // A cycle appears if `from` is already reachable from `to`.
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === from) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(outgoing.get(id) ?? []));
  }
  return false;
}

/**
 * How many days the successor has to move so the dependency holds
 * (positive = later, 0 = already satisfied). Ends are inclusive, so a
 * finish-to-start successor starts the day after its predecessor ends —
 * unless either side is a milestone, which is an instant.
 */
export function dependencyShift(dep: Dependency, tasks: Map<string, Task>, ranges: Map<string, Range>): number {
  const pred = ranges.get(dep.from);
  const succ = ranges.get(dep.to);
  if (!pred || !succ) return 0;
  let target: string;
  let actual: string;
  if (dep.type === 'FS') {
    const instant = tasks.get(dep.from)?.milestone || tasks.get(dep.to)?.milestone;
    target = instant ? pred.end : addDays(pred.end, 1);
    actual = succ.start;
  } else if (dep.type === 'SS') {
    target = pred.start;
    actual = succ.start;
  } else if (dep.type === 'FF') {
    target = pred.end;
    actual = succ.end;
  } else {
    target = pred.start;
    actual = succ.end;
  }
  return Math.max(0, diffDays(actual, target));
}

export interface Progress {
  done: number;
  total: number;
}

/** For every task with children: how many of its leaf descendants are done. */
export function computeProgress(tasks: Task[], doneSet: Set<string>): Map<string, Progress> {
  const children = buildChildrenMap(tasks);
  const memo = new Map<string, Progress>();
  const visiting = new Set<string>();

  function resolve(id: string): Progress {
    const cached = memo.get(id);
    if (cached) return cached;
    const kids = children.get(id) ?? [];
    if (kids.length === 0 || visiting.has(id)) {
      return { done: doneSet.has(id) ? 1 : 0, total: 1 };
    }
    visiting.add(id);
    const p = { done: 0, total: 0 };
    for (const k of kids) {
      const kp = resolve(k.id);
      p.done += kp.done;
      p.total += kp.total;
    }
    visiting.delete(id);
    memo.set(id, p);
    return p;
  }

  for (const t of tasks) resolve(t.id);
  return memo;
}

export type TaskStatus = 'done' | 'overdue' | 'active' | 'planned';

export function taskStatus(range: Range, isDone: boolean, today: string): TaskStatus {
  if (isDone) return 'done';
  if (range.end < today) return 'overdue';
  if (range.start > today) return 'planned';
  return 'active';
}

export const STATUS_LABELS: Record<TaskStatus, string> = {
  done: 'Завершена',
  overdue: 'Просрочена',
  active: 'В работе',
  planned: 'Запланирована',
};
