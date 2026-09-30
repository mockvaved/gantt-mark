import type { Task, Dependency } from '../types';

export interface VisibleRow {
  task: Task;
  depth: number;
  hasChildren: boolean;
}

export function visibleRows(tasks: Task[], matchFn?: (t: Task) => boolean): VisibleRow[] {
  const byParent = new Map<string, Task[]>();
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const t of tasks) {
    const key = t.parentId ?? '__root__';
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(t);
  }

  // When filtering, keep every task that matches plus all of its ancestors,
  // so the surrounding hierarchy stays visible for context.
  let included: Set<string> | null = null;
  if (matchFn) {
    included = new Set<string>();
    for (const t of tasks) {
      if (!matchFn(t)) continue;
      let cur: Task | undefined = t;
      while (cur && !included.has(cur.id)) {
        included.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    }
  }

  const rows: VisibleRow[] = [];
  function walk(parentKey: string, depth: number) {
    const kids = byParent.get(parentKey) ?? [];
    for (const t of kids) {
      if (included && !included.has(t.id)) continue;
      const childList = byParent.get(t.id) ?? [];
      const hasChildren = included
        ? childList.some((c) => included!.has(c.id))
        : childList.length > 0;
      rows.push({ task: t, depth, hasChildren });
      if (hasChildren && !t.collapsed) walk(t.id, depth + 1);
    }
  }
  walk('__root__', 0);
  return rows;
}

/** The task itself plus all of its descendants. */
export function collectDescendants(tasks: Task[], id: string): Set<string> {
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

/** Whether `id` is `ancestorId` itself or lies somewhere below it. */
export function isDescendant(tasks: Task[], ancestorId: string, id: string): boolean {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    if (cur.id === ancestorId) return true;
    seen.add(cur.id);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return false;
}

export function siblingsOf(tasks: Task[], id: string): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task) return [];
  const parent = task.parentId ?? null;
  return tasks.filter((t) => (t.parentId ?? null) === parent);
}

export function ancestorsOf(tasks: Task[], id: string): string[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out: string[] = [];
  let cur = byId.get(id);
  while (cur?.parentId && !out.includes(cur.parentId)) {
    out.push(cur.parentId);
    cur = byId.get(cur.parentId);
  }
  return out;
}

/**
 * Moves a task under `newParentId`, right before `beforeId` among its new
 * siblings (last when `beforeId` is null). Sibling order is the order of the
 * tasks array. Returns null when the move is impossible (into its own subtree
 * or under a milestone). A parent receiving its first child switches to auto
 * timing and expands, mirroring how subtasks are added.
 */
export function moveTask(
  tasks: Task[],
  id: string,
  newParentId: string | null,
  beforeId: string | null,
): Task[] | null {
  const task = tasks.find((t) => t.id === id);
  if (!task) return null;
  if (beforeId === id) return null;
  if (newParentId && isDescendant(tasks, id, newParentId)) return null;
  const parent = newParentId ? tasks.find((t) => t.id === newParentId) : null;
  if (newParentId && (!parent || parent.milestone)) return null;

  const parentHadChildren =
    !!newParentId && tasks.some((t) => t.parentId === newParentId && t.id !== id);
  const moved: Task = { ...task, parentId: newParentId };
  const rest = tasks
    .filter((t) => t.id !== id)
    .map((t) =>
      t.id === newParentId
        ? { ...t, collapsed: false, ...(parentHadChildren ? {} : { rollup: 'auto' as const }) }
        : t,
    );

  let index = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
  if (index === -1) index = rest.length;
  return [...rest.slice(0, index), moved, ...rest.slice(index)];
}

/** Makes the task the last child of its previous sibling. */
export function indentTask(tasks: Task[], id: string): Task[] | null {
  const sibs = siblingsOf(tasks, id);
  const idx = sibs.findIndex((t) => t.id === id);
  if (idx <= 0) return null;
  return moveTask(tasks, id, sibs[idx - 1].id, null);
}

/** Moves the task one level up, right after its current parent. */
export function outdentTask(tasks: Task[], id: string): Task[] | null {
  const task = tasks.find((t) => t.id === id);
  const parent = task?.parentId ? tasks.find((t) => t.id === task.parentId) : undefined;
  if (!parent) return null;
  const parentSibs = siblingsOf(tasks, parent.id);
  const next = parentSibs[parentSibs.findIndex((t) => t.id === parent.id) + 1];
  return moveTask(tasks, id, parent.parentId ?? null, next?.id ?? null);
}

export function moveTaskUp(tasks: Task[], id: string): Task[] | null {
  const sibs = siblingsOf(tasks, id);
  const idx = sibs.findIndex((t) => t.id === id);
  if (idx <= 0) return null;
  return moveTask(tasks, id, sibs[idx].parentId ?? null, sibs[idx - 1].id);
}

export function moveTaskDown(tasks: Task[], id: string): Task[] | null {
  const sibs = siblingsOf(tasks, id);
  const idx = sibs.findIndex((t) => t.id === id);
  if (idx === -1 || idx >= sibs.length - 1) return null;
  return moveTask(tasks, id, sibs[idx].parentId ?? null, sibs[idx + 2]?.id ?? null);
}

/**
 * Copies a task with its whole subtree and the dependencies inside that
 * subtree. The copy lands right after the original among its siblings.
 */
export function duplicateSubtree(
  tasks: Task[],
  deps: Dependency[],
  id: string,
  makeId: () => string,
): { tasks: Task[]; dependencies: Dependency[]; rootId: string } | null {
  if (!tasks.some((t) => t.id === id)) return null;
  const subtree = collectDescendants(tasks, id);
  const idMap = new Map<string, string>();
  for (const sid of subtree) idMap.set(sid, makeId());

  const copies: Task[] = tasks
    .filter((t) => subtree.has(t.id))
    .map((t) => ({
      ...t,
      id: idMap.get(t.id)!,
      parentId: t.id === id ? (t.parentId ?? null) : idMap.get(t.parentId!)!,
      title: t.id === id ? `${t.title} (копия)` : t.title,
    }));

  const copiedDeps: Dependency[] = deps
    .filter((d) => subtree.has(d.from) && subtree.has(d.to))
    .map((d) => ({ ...d, id: makeId(), from: idMap.get(d.from)!, to: idMap.get(d.to)! }));

  const insertAt = Math.max(...tasks.map((t, i) => (subtree.has(t.id) ? i : -1))) + 1;
  return {
    tasks: [...tasks.slice(0, insertAt), ...copies, ...tasks.slice(insertAt)],
    dependencies: [...deps, ...copiedDeps],
    rootId: idMap.get(id)!,
  };
}
