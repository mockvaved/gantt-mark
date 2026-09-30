import type { Task, Dependency } from '../types';
import { computeEffectiveRanges, computeCriticalPath } from './scheduling';

function esc(s: string): string {
  const cleaned = s
    .replace(/\\/g, '/')
    .replace(/\[/g, '(')
    .replace(/\]/g, ')')
    .replace(/\r?\n/g, ' ')
    .trim();
  return cleaned || 'Без названия';
}

export function exportToPlantUML(tasks: Task[], dependencies: Dependency[]): string {
  if (tasks.length === 0) {
    return '@startgantt\n\' Нет задач для экспорта\n@endgantt\n';
  }

  const ranges = computeEffectiveRanges(tasks);
  const critical = computeCriticalPath(tasks, dependencies, ranges);
  const alias = new Map<string, string>();
  tasks.forEach((t, i) => alias.set(t.id, `T${i + 1}`));

  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenOf = new Map<string, Task[]>();
  for (const t of tasks) {
    const key = t.parentId ?? '__root__';
    if (!childrenOf.has(key)) childrenOf.set(key, []);
    childrenOf.get(key)!.push(t);
  }

  const lines: string[] = ['@startgantt', 'printscale daily', ''];

  function emitTask(task: Task) {
    const a = alias.get(task.id)!;
    const r = ranges.get(task.id)!;
    const label = esc(task.title);
    lines.push(`[${label}] as [${a}]`);
    if (task.milestone) {
      lines.push(`[${a}] happens on ${r.start}`);
    } else {
      lines.push(`[${a}] starts ${r.start}`);
      lines.push(`[${a}] ends ${r.end}`);
    }
    if (critical.has(task.id)) {
      lines.push(`[${a}] is colored in Salmon`);
    } else if (task.milestone) {
      lines.push(`[${a}] is colored in Gold`);
    }
    if (task.assignee) {
      lines.push(`' ответственный: ${esc(task.assignee)}`);
    }
    if (task.teams && task.teams.length > 0) {
      lines.push(`' команды: ${esc(task.teams.join(', '))}`);
    }
    if (task.stream) {
      lines.push(`' стрим: ${esc(task.stream)}`);
    }
    if (task.comment) {
      lines.push(`' комментарий: ${esc(task.comment)}`);
    }
    lines.push('');
  }

  function walk(parentKey: string) {
    const kids = childrenOf.get(parentKey) ?? [];
    for (const t of kids) {
      emitTask(t);
      if (childrenOf.has(t.id)) {
        lines.push(`-- ${esc(t.title)}: подзадачи --`);
        walk(t.id);
      }
    }
  }

  walk('__root__');

  if (dependencies.length > 0) {
    lines.push('\' Зависимости');
    for (const d of dependencies) {
      if (!byId.has(d.from) || !byId.has(d.to)) continue;
      const a = alias.get(d.from)!;
      const b = alias.get(d.to)!;
      const edge =
        d.type === 'FS'
          ? `[${b}] starts at [${a}]'s end`
          : d.type === 'SS'
            ? `[${b}] starts at [${a}]'s start`
            : d.type === 'FF'
              ? `[${b}] ends at [${a}]'s end`
              : `[${b}] ends at [${a}]'s start`;
      lines.push(edge);
    }
  }

  lines.push('@endgantt');
  return lines.join('\n');
}
