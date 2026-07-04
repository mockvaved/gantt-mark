import type { Task } from '../types';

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
