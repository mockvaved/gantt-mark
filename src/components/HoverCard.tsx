import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Task } from '../types';
import type { Progress, Range } from '../lib/scheduling';
import { taskStatus, STATUS_LABELS } from '../lib/scheduling';
import { diffDays, formatShort } from '../lib/dateUtils';
import { colorForName } from '../lib/layout';
import { Avatar, TeamPill } from './ui/People';

const STATUS_DOT = {
  done: 'bg-emerald-500',
  overdue: 'bg-red-500',
  active: 'bg-indigo-500',
  planned: 'bg-slate-400',
};

const W = 280;

export default function HoverCard({
  task,
  range,
  isDone,
  progress,
  today,
  x,
  y,
}: {
  task: Task;
  range: Range;
  isDone: boolean;
  progress?: Progress;
  today: string;
  x: number;
  y: number;
}) {
  // Follow the cursor locally and appear after a short delay to avoid flicker.
  const [pos, setPos] = useState({ x, y });
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 350);
    const onMove = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', onMove);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('mousemove', onMove);
    };
  }, []);
  if (!visible) return null;

  const status = taskStatus(range, isDone, today);
  const days = diffDays(range.start, range.end) + 1;
  const left = pos.x + 16 + W > window.innerWidth - 8 ? pos.x - W - 12 : pos.x + 16;
  const top = Math.min(pos.y + 18, window.innerHeight - 190);

  return createPortal(
    <div
      className="animate-fade pointer-events-none fixed z-[60] flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-white/95 p-3 text-xs shadow-xl shadow-slate-900/10 backdrop-blur"
      style={{ left, top, width: W }}
    >
      <div className="text-sm leading-snug font-semibold text-slate-900">{task.title}</div>
      <div className="flex items-center gap-2 text-slate-500">
        <span className="flex items-center gap-1.5 font-medium text-slate-700">
          <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
          {STATUS_LABELS[status]}
        </span>
        <span>·</span>
        <span className="tabular-nums">
          {task.milestone ? formatShort(range.start) : `${formatShort(range.start)} – ${formatShort(range.end)} · ${days} дн.`}
        </span>
      </div>
      {(task.assignee || (task.teams && task.teams.length > 0) || task.stream) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.assignee && (
            <span className="flex items-center gap-1.5 text-slate-700">
              <Avatar name={task.assignee} size={18} className="ring-0" />
              {task.assignee}
            </span>
          )}
          {task.teams?.map((t) => <TeamPill key={t} name={t} size="xs" />)}
          {task.stream && (
            <span className="flex items-center gap-1 text-slate-500">
              <span className="h-2 w-2 rounded-full" style={{ background: colorForName(task.stream) }} />
              {task.stream}
            </span>
          )}
        </div>
      )}
      {progress && (
        <div className="flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
          <span className="tabular-nums text-slate-500">
            {progress.done}/{progress.total}
          </span>
        </div>
      )}
      {task.comment && <p className="line-clamp-2 leading-relaxed text-slate-500">{task.comment}</p>}
    </div>,
    document.body,
  );
}
