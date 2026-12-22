import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Diamond, LayoutDashboard, TriangleAlert, User, Users, UserX, X } from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { buildSprintBoard, type BoardColumn, type BoardEntry, type BoardGroup, type BoardMode } from '../lib/dashboard';
import { sprintNumberForDate } from '../lib/sprints';
import { formatShort } from '../lib/dateUtils';
import Button from './ui/Button';
import Segmented from './ui/Segmented';
import { Avatar, TeamPill } from './ui/People';

const VISIBLE_SPRINTS = 3;

function EntryRow({ entry, onOpen }: { entry: BoardEntry; onOpen: (id: string) => void }) {
  const { task, range, overdue, hasChildren, parentTitle } = entry;
  return (
    <li>
      <button
        onClick={() => onOpen(task.id)}
        className="group flex w-full items-start gap-2 rounded-lg bg-white px-2.5 py-2 text-left ring-1 ring-slate-200/80 transition-all hover:shadow-sm hover:ring-indigo-300"
      >
        {task.milestone && <Diamond size={12} className="mt-0.5 flex-shrink-0 fill-amber-400 text-amber-500" />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`truncate text-xs text-slate-800 group-hover:text-indigo-700 ${hasChildren ? 'font-semibold' : 'font-medium'}`}>
            {task.title}
          </span>
          {parentTitle && <span className="truncate text-[10px] text-slate-400">{parentTitle}</span>}
        </span>
        <span
          className={`flex flex-shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
            overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
          }`}
          title={overdue ? 'Срок прошёл' : 'Срок'}
        >
          {overdue && <TriangleAlert size={11} />}
          {task.milestone ? formatShort(range.start) : `до ${formatShort(range.end)}`}
        </span>
      </button>
    </li>
  );
}

function GroupBlock({ group, onOpen }: { group: BoardGroup; onOpen: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        {group.kind === 'team' && <TeamPill name={group.name} />}
        {group.kind === 'person' && (
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Avatar name={group.name} size={20} className="ring-0" />
            <span className="truncate">{group.name}</span>
          </span>
        )}
        {group.kind === 'none' && (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <UserX size={14} />
            {group.name}
          </span>
        )}
        <span className="ml-auto text-[11px] font-medium tabular-nums text-slate-400">{group.entries.length}</span>
      </div>
      <ul className="flex flex-col gap-1">
        {group.entries.map((e) => (
          <EntryRow key={e.task.id} entry={e} onOpen={onOpen} />
        ))}
      </ul>
    </div>
  );
}

function SprintColumn({ col, onOpen }: { col: BoardColumn; onOpen: (id: string) => void }) {
  return (
    <div
      className={`flex min-w-[280px] flex-1 flex-col gap-3 rounded-2xl p-3 ${
        col.isCurrent ? 'bg-indigo-50/60 ring-1 ring-indigo-200' : 'bg-slate-100/80 ring-1 ring-slate-200/70'
      }`}
    >
      <div className="flex items-start justify-between gap-2 px-0.5">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            Спринт {col.n}
            {col.isCurrent && (
              <span className="rounded-full bg-indigo-600 px-1.5 py-px text-[10px] font-semibold text-white">текущий</span>
            )}
          </div>
          <div className="text-xs text-slate-400">
            {col.periods.map((p) => `${formatShort(p.start)} – ${formatShort(p.end)}`).join(' · ')}
          </div>
        </div>
        <div className="flex flex-col items-end text-[11px] text-slate-500">
          <span className="tabular-nums">задач: {col.total}</span>
          {col.overdue > 0 && <span className="font-medium tabular-nums text-red-600">просрочено: {col.overdue}</span>}
        </div>
      </div>
      {col.groups.length > 0 ? (
        <div className="flex flex-col gap-4">
          {col.groups.map((g) => (
            <GroupBlock key={`${g.kind}:${g.name}`} group={g} onOpen={onOpen} />
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-400">
          Нет открытых задач в этом спринте
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, ranges, doneSet, today, revealTask } = useGantt();
  const [mode, setMode] = useState<BoardMode>('all');
  const [offset, setOffset] = useState(0);

  const current = sprintNumberForDate(today);
  const columns = useMemo(() => {
    const numbers = Array.from({ length: VISIBLE_SPRINTS }, (_, i) => current + offset + i);
    return buildSprintBoard(state.tasks, ranges, doneSet, numbers, current, mode, today);
  }, [state.tasks, ranges, doneSet, current, offset, mode, today]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  function openTask(id: string) {
    revealTask(id);
    onClose();
  }

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] transition-opacity duration-300 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={onClose}
      />
      <div
        className={`fixed inset-x-0 top-0 z-50 flex max-h-[85vh] flex-col bg-white shadow-2xl shadow-slate-900/20 transition-transform duration-300 ease-out ${
          open ? 'translate-y-0' : 'pointer-events-none -translate-y-full'
        }`}
        aria-hidden={!open}
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <LayoutDashboard size={16} className="text-indigo-500" />
            Дашборд
            <span className="font-normal text-slate-400">· задачи в работе</span>
          </h2>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'all', label: 'Все' },
              { value: 'teams', label: 'Команды', icon: Users },
              { value: 'people', label: 'Люди', icon: User },
            ]}
          />
          <div className="ml-auto flex items-center gap-1">
            <Button size="sm" variant="ghost" iconOnly icon={ChevronLeft} title="Предыдущий спринт" onClick={() => setOffset((o) => o - 1)} />
            <Button size="sm" pressed={offset === 0} onClick={() => setOffset(0)}>
              Текущий
            </Button>
            <Button size="sm" variant="ghost" iconOnly icon={ChevronRight} title="Следующий спринт" onClick={() => setOffset((o) => o + 1)} />
            <div className="mx-1 h-5 w-px bg-slate-200" />
            <Button size="sm" variant="ghost" iconOnly icon={X} title="Закрыть (Esc)" onClick={onClose} />
          </div>
        </div>
        <div className="flex gap-3 overflow-auto bg-slate-50/60 p-4">
          {columns.map((col) => (
            <SprintColumn key={col.n} col={col} onOpen={openTask} />
          ))}
        </div>
      </div>
    </>
  );
}
