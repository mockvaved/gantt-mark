import { useMemo, useRef } from 'react';
import {
  CircleQuestionMark,
  Crosshair,
  Ellipsis,
  EyeOff,
  FileCode,
  FolderOpen,
  LayoutDashboard,
  Minus,
  Plus,
  Redo2,
  Save,
  Sparkles,
  Trash,
  Undo2,
  User,
  Users,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { MIN_DAY_WIDTH, MAX_DAY_WIDTH, colorForName } from '../lib/layout';
import { downloadProject, parseProjectFile } from '../lib/projectFile';
import { collectAssignees, collectTeams } from '../lib/people';
import { MOD, SHIFT } from '../lib/platform';
import Button from './ui/Button';
import { MenuButton, type MenuItem } from './ui/Menu';
import { Avatar } from './ui/People';

function Divider() {
  return <div className="mx-1 h-5 w-px flex-shrink-0 bg-slate-200" />;
}

function FilterButton({
  icon,
  label,
  value,
  options,
  onChange,
  renderLeading,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  options: string[];
  onChange: (v: string | null) => void;
  renderLeading: (name: string) => React.ReactNode;
}) {
  const items: MenuItem[] =
    options.length === 0
      ? [{ type: 'label', label: 'Пока никого не назначено' }]
      : [
          { label: 'Все', checked: !value, onSelect: () => onChange(null) },
          { type: 'separator' },
          ...options.map<MenuItem>((o) => ({
            label: o,
            leading: renderLeading(o),
            checked: o === value,
            onSelect: () => onChange(o),
          })),
        ];
  return (
    <div className="flex items-center">
      <MenuButton size="md" icon={icon} pressed={!!value} items={items} minWidth={220} className={value ? 'rounded-r-none' : ''}>
        <span className="max-w-[120px] truncate">{value ?? label}</span>
      </MenuButton>
      {value && (
        <Button
          size="md"
          iconOnly
          pressed
          icon={X}
          className="-ml-px rounded-l-none"
          title="Сбросить фильтр"
          onClick={() => onChange(null)}
        />
      )}
    </div>
  );
}

export default function Topbar({
  onExport,
  onToggleDashboard,
  dashboardOpen,
  onShowShortcuts,
}: {
  onExport: () => void;
  onToggleDashboard: () => void;
  dashboardOpen: boolean;
  onShowShortcuts: () => void;
}) {
  const {
    state,
    setZoom,
    loadDemo,
    clearAll,
    importProject,
    showToast,
    showCriticalPath,
    setShowCriticalPath,
    assigneeFilter,
    setAssigneeFilter,
    teamFilter,
    setTeamFilter,
    hideClosed,
    setHideClosed,
    requestToday,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useGantt();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const assignees = useMemo(() => collectAssignees(state.tasks), [state.tasks]);
  const teams = useMemo(() => collectTeams(state.tasks), [state.tasks]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseProjectFile(String(reader.result));
      if (parsed) importProject(parsed);
      else showToast('Не удалось прочитать файл: это не проект МАРК', { tone: 'error' });
    };
    reader.readAsText(file);
  }

  return (
    <header className="relative z-30 flex h-14 flex-shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-3">
      <div className="mr-2 flex items-center gap-2">
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 shadow-sm shadow-indigo-500/30">
          <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white">
            <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
          </svg>
        </div>
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-slate-900">МАРК</span>
          <span className="text-[10px] font-medium text-slate-400">диаграмма Ганта</span>
        </div>
      </div>

      <Divider />

      <Button variant="ghost" iconOnly icon={Undo2} disabled={!canUndo} onClick={undo} title={`Отменить (${MOD}Z)`} aria-label="Отменить" />
      <Button variant="ghost" iconOnly icon={Redo2} disabled={!canRedo} onClick={redo} title={`Повторить (${MOD}${SHIFT}Z)`} aria-label="Повторить" />

      <Divider />

      <div className="flex h-8 items-center rounded-lg bg-white ring-1 ring-inset ring-slate-200">
        <Button
          variant="ghost"
          iconOnly
          icon={Minus}
          className="rounded-r-none"
          onClick={() => setZoom(state.dayWidth - 6)}
          disabled={state.dayWidth <= MIN_DAY_WIDTH}
          title={`Мельче (или ${MOD}колесо)`}
          aria-label="Уменьшить масштаб"
        />
        <span className="w-10 text-center text-xs font-medium tabular-nums text-slate-500" title="Ширина дня">
          {state.dayWidth}px
        </span>
        <Button
          variant="ghost"
          iconOnly
          icon={Plus}
          className="rounded-l-none"
          onClick={() => setZoom(state.dayWidth + 6)}
          disabled={state.dayWidth >= MAX_DAY_WIDTH}
          title={`Крупнее (или ${MOD}колесо)`}
          aria-label="Увеличить масштаб"
        />
      </div>
      <Button icon={Crosshair} onClick={requestToday} title="Прокрутить к сегодняшнему дню (T)">
        Сегодня
      </Button>

      <Divider />

      <Button
        icon={Zap}
        pressed={showCriticalPath}
        onClick={() => setShowCriticalPath(!showCriticalPath)}
        title="Подсветить критический путь: цепочку связей без запаса по времени"
      >
        Крит. путь
      </Button>
      <FilterButton
        icon={User}
        label="Люди"
        value={assigneeFilter}
        options={assignees}
        onChange={setAssigneeFilter}
        renderLeading={(n) => <Avatar name={n} size={16} className="ring-0" />}
      />
      <FilterButton
        icon={Users}
        label="Команды"
        value={teamFilter}
        options={teams}
        onChange={setTeamFilter}
        renderLeading={(n) => <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorForName(n) }} />}
      />
      <Button
        icon={EyeOff}
        pressed={hideClosed}
        onClick={() => setHideClosed(!hideClosed)}
        title="Скрыть завершённые задачи (группа закрыта, когда закрыты все её подзадачи)"
      >
        Скрыть закрытые
      </Button>

      <div className="ml-auto flex items-center gap-1.5">
        <Button
          icon={LayoutDashboard}
          pressed={dashboardOpen}
          onClick={onToggleDashboard}
          title="Задачи в работе по спринтам, командам и людям (D)"
        >
          Дашборд
        </Button>
        <MenuButton
          variant="primary"
          icon={Save}
          align="end"
          minWidth={250}
          items={[
            { label: 'Сохранить в файл .json', icon: Save, shortcut: `${MOD}S`, onSelect: () => downloadProject(state) },
            { label: 'Открыть файл проекта…', icon: FolderOpen, onSelect: () => fileInputRef.current?.click() },
            { type: 'separator' },
            { label: 'Экспорт в PlantUML…', icon: FileCode, onSelect: onExport },
          ]}
        >
          Файл
        </MenuButton>
        <MenuButton
          variant="ghost"
          iconOnly
          icon={Ellipsis}
          align="end"
          aria-label="Ещё"
          title="Ещё"
          minWidth={230}
          items={[
            { label: 'Загрузить демо-проект', icon: Sparkles, onSelect: loadDemo },
            { label: 'Горячие клавиши', icon: CircleQuestionMark, shortcut: '?', onSelect: onShowShortcuts },
            { type: 'separator' },
            {
              label: 'Удалить все задачи',
              icon: Trash,
              danger: true,
              disabled: state.tasks.length === 0,
              onSelect: clearAll,
            },
          ]}
        />
      </div>
      <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleFileChange} className="hidden" />
    </header>
  );
}
