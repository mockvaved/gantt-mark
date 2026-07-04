import type { Task, Dependency } from '../types';
import { diffDays } from './dateUtils';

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
 * Simplified critical-path method supporting FS/SS/FF/SF dependency types.
 * Returns the set of task ids with zero slack. Returns an empty set if the
 * dependency graph contains a cycle.
 */
export function computeCriticalPath(
  tasks: Task[],
  deps: Dependency[],
  ranges: Map<string, Range>,
): Set<string> {
  if (tasks.length === 0) return new Set();
  const byId = new Map(tasks.map((t) => [t.id, t]));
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

  const projectEnd = Math.max(...order.map((id) => EE.get(id)!));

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
    if (LS.get(id)! - ES.get(id)! <= 0) critical.add(id);
  }
  return critical;
}
