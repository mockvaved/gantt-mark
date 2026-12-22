import { useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  Copy,
  CornerDownRight,
  Diamond,
  Layers,
  Link2,
  ListTree,
  MousePointerClick,
  Trash,
  TriangleAlert,
  User,
  Users,
  X,
} from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { dependencyShift, taskStatus, STATUS_LABELS, type TaskStatus } from '../lib/scheduling';
import { collectAssignees, collectTeams, collectStreams } from '../lib/people';
import { sprintsInRange } from '../lib/sprints';
import { addDays, diffDays, formatShort } from '../lib/dateUtils';
import { colorForName } from '../lib/layout';
import { MOD, SHIFT } from '../lib/platform';
import type { Dependency, DepType, Task } from '../types';
import Button from './ui/Button';
import Combobox from './ui/Combobox';
import Segmented from './ui/Segmented';
import Switch from './ui/Switch';
import { MenuButton } from './ui/Menu';
import { Avatar, TeamPill } from './ui/People';

const DEP_LABELS: Record<DepType, string> = {
  FS: 'Окончание → начало',
  SS: 'Начало → начало',
  FF: 'Окончание → окончание',
  SF: 'Начало → окончание',
};

const STATUS_STYLES: Record<TaskStatus, string> = {
  done: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  overdue: 'bg-red-50 text-red-700 ring-red-200',
  active: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  planned: 'bg-slate-100 text-slate-600 ring-slate-200',
};

const INPUT =
  'h-9 w-full rounded-lg bg-white px-2.5 text-sm text-slate-800 ring-1 ring-inset ring-slate-200 transition-shadow hover:ring-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 disabled:bg-slate-50 disabled:text-slate-400 disabled:hover:ring-slate-200';

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5 border-t border-slate-100 px-4 py-4">
      <div className="flex min-h-6 items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function OwnerPicker({ task }: { task: Task }) {
  const { state, updateTask } = useGantt();
  const teams = task.teams ?? [];
  const [mode, setMode] = useState<'person' | 'team'>(teams.length > 0 ? 'team' : 'person');
  const people = collectAssignees(state.tasks);
  const allTeams = collectTeams(state.tasks);

  function removeTeam(name: string) {
    const next = teams.filter((t) => t !== name);
    updateTask(task.id, { teams: next.length > 0 ? next : undefined });
  }

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        stretch
        value={mode}
        onChange={setMode}
        options={[
          { value: 'person', label: 'Человек', icon: User },
          { value: 'team', label: 'Команда', icon: Users },
        ]}
      />
      {mode === 'person' ? (
        <Combobox
          value={task.assignee ?? ''}
          options={people}
          placeholder="Имя ответственного"
          createLabel="Назначить"
          leading={
            task.assignee ? <Avatar name={task.assignee} size={20} /> : <User size={15} className="text-slate-400" />
          }
          renderOption={(n) => (
            <>
              <Avatar name={n} size={20} />
              <span className="truncate">{n}</span>
            </>
          )}
          // Assignee and teams are mutually exclusive: picking a person drops the teams.
          onCommit={(name) =>
            updateTask(task.id, name ? { assignee: name, teams: undefined } : { assignee: undefined })
          }
        />
      ) : (
        <>
          {teams.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {teams.map((t) => (
                <TeamPill key={t} name={t} onRemove={() => removeTeam(t)} />
              ))}
            </div>
          )}
          <Combobox
            value=""
            clearOnCommit
            options={allTeams.filter((t) => !teams.includes(t))}
            placeholder={teams.length > 0 ? 'Ещё одна команда…' : 'Название команды'}
            createLabel="Создать команду"
            leading={<Users size={15} className="text-slate-400" />}
            renderOption={(n) => <TeamPill name={n} />}
            onCommit={(name) => {
              if (!teams.includes(name)) updateTask(task.id, { teams: [...teams, name], assignee: undefined });
            }}
          />
        </>
      )}
      {mode === 'person' && teams.length > 0 && (
        <p className="text-[11px] leading-snug text-amber-700">
          Сейчас назначены команды: {teams.join(', ')}. Выбор человека заменит их.
        </p>
      )}
      {mode === 'team' && task.assignee && (
        <p className="text-[11px] leading-snug text-amber-700">
          Сейчас ответственный: {task.assignee}. Команда заменит его.
        </p>
      )}
    </div>
  );
}

function DependencyRow({
  dep,
  direction,
  other,
  violatedBy,
}: {
  dep: Dependency;
  direction: 'in' | 'out';
  other: Task | undefined;
  violatedBy: number;
}) {
  const { updateDependency, deleteDependency, alignDependency, revealTask } = useGantt();
  const Arrow = direction === 'in' ? ArrowLeft : ArrowRight;
  return (
    <div className="flex flex-col gap-1">
      <div
        className={`flex items-center gap-1.5 rounded-lg py-1 pr-1 pl-2 ring-1 ring-inset ${
          violatedBy > 0 ? 'bg-red-50/70 ring-red-200' : 'bg-slate-50 ring-slate-100'
        }`}
      >
        <Arrow size={13} className="flex-shrink-0 text-slate-400" />
        <button
          onClick={() => other && revealTask(other.id)}
          className="min-w-0 flex-1 truncate text-left text-xs text-slate-700 hover:text-indigo-600"
          title={other?.title}
        >
          {other?.title ?? '?'}
        </button>
        <MenuButton
          size="xs"
          variant="ghost"
          title={DEP_LABELS[dep.type]}
          className="font-mono text-[11px]"
          align="end"
          items={(Object.keys(DEP_LABELS) as DepType[]).map((t) => ({
            label: `${t} · ${DEP_LABELS[t]}`,
            checked: t === dep.type,
            onSelect: () => updateDependency(dep.id, { type: t }),
          }))}
        >
          {dep.type}
        </MenuButton>
        <Button
          size="xs"
          variant="ghost"
          iconOnly
          icon={X}
          title="Удалить связь"
          onClick={() => deleteDependency(dep.id)}
        />
      </div>
      {violatedBy > 0 && (
        <div className="flex items-center gap-1.5 pl-1 text-[11px] text-red-600">
          <TriangleAlert size={12} className="flex-shrink-0" />
          <span className="flex-1">Связь нарушена на {violatedBy} дн.</span>
          <button onClick={() => alignDependency(dep.id)} className="font-semibold hover:underline">
            Сдвинуть преемника
          </button>
        </div>
      )}
    </div>
  );
}

function EmptyInspector() {
  const hints: [string, string][] = [
    ['Enter', 'задача ниже'],
    [`${SHIFT}Enter`, 'подзадача'],
    ['Tab', 'вложить'],
    ['F2', 'переименовать'],
    [`${MOD}Z`, 'отменить'],
  ];
  return (
    <aside className="flex w-[340px] flex-shrink-0 flex-col items-center justify-center gap-4 border-l border-slate-200 bg-white p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <MousePointerClick size={22} />
      </div>
      <div>
        <p className="text-sm font-semibold text-slate-700">Ничего не выбрано</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Выберите задачу в списке или на диаграмме, чтобы увидеть и изменить её свойства.
        </p>
      </div>
      <div className="grid w-full max-w-[220px] grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-left text-xs">
        {hints.map(([k, v]) => (
          <div key={k} className="contents">
            <kbd className="justify-self-end rounded-md bg-slate-100 px-1.5 py-0.5 font-sans text-[11px] font-semibold text-slate-500 ring-1 ring-slate-200">
              {k}
            </kbd>
            <span className="text-slate-500">{v}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

export default function Inspector() {
  const {
    state,
    ranges,
    doneSet,
    progress,
    parentIds,
    today,
    selectedId,
    setSelectedId,
    updateTask,
    deleteTask,
    duplicateTask,
    addSubtask,
    setLinkSourceId,
    linkSourceId,
  } = useGantt();

  const task = state.tasks.find((t) => t.id === selectedId) ?? null;
  if (!task) return <EmptyInspector />;

  const id = task.id;
  const children = state.tasks.filter((t) => t.parentId === id);
  const isParent = parentIds.has(id);
  const isDone = doneSet.has(id);
  const effective = ranges.get(id) ?? { start: task.start, end: task.end };
  const isAutoLocked = task.rollup === 'auto' && isParent;
  const status = taskStatus(effective, isDone, today);
  const prog = progress.get(id);

  const periods = sprintsInRange(effective.start, effective.end);
  const startSprint = periods[0]?.n;
  const endSprint = periods.at(-1)?.n;
  const sprintLabel = !periods.length ? 'Каникулы'
    : startSprint === endSprint ? `Спринт ${startSprint}` : `Спринты ${startSprint}–${endSprint}`;
  const duration = diffDays(effective.start, effective.end) + 1;

  const byId = new Map(state.tasks.map((t) => [t.id, t]));
  const incoming = state.dependencies.filter((d) => d.to === id);
  const outgoing = state.dependencies.filter((d) => d.from === id);
  const streams = collectStreams(state.tasks);

  const kind = task.milestone
    ? { icon: Diamond, label: 'Веха', color: 'text-amber-500' }
    : isParent
      ? { icon: Layers, label: 'Группа задач', color: 'text-slate-500' }
      : { icon: ListTree, label: 'Задача', color: 'text-indigo-500' };
  const KindIcon = kind.icon;

  function changeStart(v: string) {
    if (!v) return;
    if (task!.milestone) return updateTask(id, { start: v, end: v });
    // Moving the start past the end shifts the whole task, keeping its duration.
    const dur = diffDays(task!.start, task!.end);
    updateTask(id, v > task!.end ? { start: v, end: addDays(v, dur) } : { start: v });
  }

  function changeEnd(v: string) {
    if (!v) return;
    updateTask(id, { end: v < task!.start ? task!.start : v });
  }

  return (
    <aside className="flex w-[340px] flex-shrink-0 flex-col border-l border-slate-200 bg-white">
      {/* Keyed by task: switching tasks starts at the top instead of the old scroll position. */}
      <div key={id} className="flex-1 overflow-y-auto">
        <header className="flex flex-col gap-2.5 px-4 pt-3 pb-4">
          <div className="flex items-center justify-between">
            <span className={`flex items-center gap-1.5 text-xs font-medium ${kind.color}`}>
              <KindIcon size={14} className={task.milestone ? 'fill-amber-400' : ''} />
              {kind.label}
            </span>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              icon={X}
              title="Закрыть (Esc)"
              onClick={() => setSelectedId(null)}
            />
          </div>
          <textarea
            key={id}
            value={task.title}
            rows={1}
            placeholder="Название задачи"
            onChange={(e) =>
              updateTask(id, { title: e.target.value.replace(/\n/g, ' ') }, { key: `title:${id}` })
            }
            onBlur={(e) => {
              if (!e.target.value.trim()) updateTask(id, { title: 'Без названия' });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            className="field-sizing-content -mx-1.5 resize-none rounded-lg px-1.5 py-1 text-lg leading-snug font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500/50 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLES[status]}`}>
              {STATUS_LABELS[status]}
            </span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
              {sprintLabel}
            </span>
            {task.stream && (
              <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: colorForName(task.stream) }} />
                {task.stream}
              </span>
            )}
          </div>
        </header>

        <Section
          title="Сроки"
          action={
            !task.milestone && (
              <span className="flex items-center gap-1 text-xs text-slate-500">
                <CalendarDays size={13} />
                {duration} дн.
              </span>
            )
          }
        >
          <div className={`grid gap-2 ${task.milestone ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <label className="flex flex-col gap-1 text-xs text-slate-500">
              {task.milestone ? 'Дата' : 'Начало'}
              <input
                type="date"
                value={isAutoLocked ? effective.start : task.start}
                disabled={isAutoLocked}
                onChange={(e) => changeStart(e.target.value)}
                className={INPUT}
              />
            </label>
            {!task.milestone && (
              <label className="flex flex-col gap-1 text-xs text-slate-500">
                Окончание
                <input
                  type="date"
                  value={isAutoLocked ? effective.end : task.end}
                  disabled={isAutoLocked}
                  min={task.start}
                  onChange={(e) => changeEnd(e.target.value)}
                  className={INPUT}
                />
              </label>
            )}
          </div>
          {isParent && !task.milestone && (
            <Switch
              checked={task.rollup === 'auto'}
              onChange={(v) => updateTask(id, { rollup: v ? 'auto' : 'free' })}
              label="Тайминг от подзадач"
              hint={
                isAutoLocked
                  ? 'Сроки считаются от первой до последней подзадачи'
                  : 'Сроки группы задаются вручную'
              }
            />
          )}
        </Section>

        <Section title="Исполнитель">
          <OwnerPicker key={id} task={task} />
        </Section>

        <Section title="Стрим">
          <Combobox
            key={id}
            value={task.stream ?? ''}
            options={streams}
            placeholder="Например, Backend"
            createLabel="Новый стрим"
            leading={
              <span
                className="h-2.5 w-2.5 flex-shrink-0 rounded-full ring-1 ring-black/5"
                style={{ background: task.stream ? colorForName(task.stream) : '#e2e8f0' }}
              />
            }
            renderOption={(n) => (
              <>
                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: colorForName(n) }} />
                <span className="truncate">{n}</span>
              </>
            )}
            onCommit={(v) => updateTask(id, { stream: v || undefined })}
          />
        </Section>

        <Section title="Комментарий">
          <textarea
            key={id}
            value={task.comment ?? ''}
            placeholder="Заметки, ссылки, договорённости…"
            rows={3}
            onChange={(e) => updateTask(id, { comment: e.target.value || undefined }, { key: `comment:${id}` })}
            className="field-sizing-content min-h-[76px] w-full resize-none rounded-lg bg-white px-2.5 py-2 text-sm text-slate-800 ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 hover:ring-slate-300 focus:ring-2 focus:ring-indigo-500/60 focus:outline-none"
          />
        </Section>

        <Section title="Параметры">
          <Switch
            tone="emerald"
            checked={isDone}
            disabled={isParent}
            onChange={(v) => updateTask(id, { done: v })}
            label="Завершена"
            hint={isParent ? 'Закроется сама, когда будут закрыты все подзадачи' : undefined}
          />
          <Switch
            tone="amber"
            checked={!!task.milestone}
            disabled={isParent}
            onChange={(v) =>
              updateTask(id, {
                milestone: v,
                end: v ? task.start : task.end > task.start ? task.end : addDays(task.start, 2),
              })
            }
            label="Веха"
            hint={isParent ? 'У группы задач не может быть вехой' : 'Ключевое событие без длительности'}
          />
        </Section>

        {isParent && (
          <Section
            title={`Подзадачи · ${children.length}`}
            action={
              <Button
                size="xs"
                variant="ghost"
                icon={CornerDownRight}
                onClick={() => addSubtask(id, { rename: true })}
              >
                Добавить
              </Button>
            }
          >
            {prog && (
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${(prog.done / prog.total) * 100}%` }}
                  />
                </div>
                <span className="text-[11px] font-medium tabular-nums text-slate-500">
                  {prog.done}/{prog.total}
                </span>
              </div>
            )}
            <div className="flex flex-col gap-1">
              {children.map((c) => {
                const cr = ranges.get(c.id)!;
                const cDone = doneSet.has(c.id);
                return (
                  <button
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-50"
                  >
                    <span
                      className={`flex h-3.5 w-3.5 flex-shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${
                        cDone ? 'bg-emerald-500 text-white ring-emerald-500' : 'ring-slate-300'
                      }`}
                    >
                      {cDone && <Check size={9} strokeWidth={3.5} />}
                    </span>
                    <span className={`min-w-0 flex-1 truncate ${cDone ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {c.title}
                    </span>
                    {c.assignee && <Avatar name={c.assignee} size={18} />}
                    {!c.assignee && c.teams?.[0] && <TeamPill name={c.teams[0]} size="xs" />}
                    <span className={`flex-shrink-0 tabular-nums ${!cDone && cr.end < today ? 'text-red-500' : 'text-slate-400'}`}>
                      {formatShort(cr.end)}
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>
        )}

        <Section
          title="Зависимости"
          action={
            <Button
              size="xs"
              variant="ghost"
              icon={Link2}
              pressed={linkSourceId === id}
              onClick={() => setLinkSourceId(linkSourceId === id ? null : id)}
              title="Затем кликните по задаче-преемнику"
            >
              {linkSourceId === id ? 'Выберите цель…' : 'Связать'}
            </Button>
          }
        >
          {incoming.length === 0 && outgoing.length === 0 && (
            <p className="text-xs leading-relaxed text-slate-400">
              Связей нет. Нажмите «Связать» и кликните по задаче, которая должна идти после этой.
            </p>
          )}
          {incoming.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-slate-400">Зависит от</span>
              {incoming.map((d) => (
                <DependencyRow
                  key={d.id}
                  dep={d}
                  direction="in"
                  other={byId.get(d.from)}
                  violatedBy={dependencyShift(d, byId, ranges)}
                />
              ))}
            </div>
          )}
          {outgoing.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] text-slate-400">Блокирует</span>
              {outgoing.map((d) => (
                <DependencyRow
                  key={d.id}
                  dep={d}
                  direction="out"
                  other={byId.get(d.to)}
                  violatedBy={dependencyShift(d, byId, ranges)}
                />
              ))}
            </div>
          )}
        </Section>
      </div>

      <footer className="flex gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-3">
        <Button size="sm" icon={Copy} className="flex-1" onClick={() => duplicateTask(id)} title={`${MOD}D`}>
          Дублировать
        </Button>
        <Button size="sm" variant="danger" icon={Trash} className="flex-1" onClick={() => deleteTask(id)} title="Delete">
          Удалить
        </Button>
      </footer>
    </aside>
  );
}
