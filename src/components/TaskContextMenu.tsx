import {
  ArrowDown,
  ArrowUp,
  CircleCheck,
  Copy,
  CornerDownRight,
  Diamond,
  Link2,
  ListIndentDecrease,
  ListIndentIncrease,
  Pencil,
  Plus,
  Trash,
} from 'lucide-react';
import Menu, { type MenuItem } from './ui/Menu';
import { useGantt } from '../store/useGantt';
import { siblingsOf } from '../lib/tree';
import { MOD, SHIFT } from '../lib/platform';

/** Right-click / "⋯" menu for a task; the position lives in the store. */
export default function TaskContextMenu() {
  const api = useGantt();
  const { contextMenu, closeContextMenu, state, parentIds } = api;
  if (!contextMenu) return null;

  const task = state.tasks.find((t) => t.id === contextMenu.taskId);
  if (!task) return null;
  const id = task.id;
  const sibs = siblingsOf(state.tasks, id);
  const idx = sibs.findIndex((t) => t.id === id);
  const isParent = parentIds.has(id);
  const prev = sibs[idx - 1];

  const items: MenuItem[] = [
    { label: 'Переименовать', icon: Pencil, shortcut: 'F2', onSelect: () => api.setRenamingId(id) },
    {
      label: 'Добавить подзадачу',
      icon: CornerDownRight,
      shortcut: `${SHIFT}Enter`,
      disabled: task.milestone,
      onSelect: () => api.addSubtask(id, { selectChild: true, rename: true }),
    },
    { label: 'Задача ниже', icon: Plus, shortcut: 'Enter', onSelect: () => api.insertTaskAfter(id) },
    { label: 'Веха рядом', icon: Diamond, onSelect: () => api.addMilestone(task.parentId ?? null) },
    { label: 'Дублировать', icon: Copy, shortcut: `${MOD}D`, onSelect: () => api.duplicateTask(id) },
    { type: 'separator' },
    { label: 'Выше', icon: ArrowUp, shortcut: `${MOD}↑`, disabled: idx <= 0, onSelect: () => api.moveTaskUp(id) },
    {
      label: 'Ниже',
      icon: ArrowDown,
      shortcut: `${MOD}↓`,
      disabled: idx >= sibs.length - 1,
      onSelect: () => api.moveTaskDown(id),
    },
    {
      label: 'Вложить в задачу выше',
      icon: ListIndentIncrease,
      shortcut: 'Tab',
      disabled: !prev || !!prev.milestone,
      onSelect: () => api.indentTask(id),
    },
    {
      label: 'Вынести на уровень выше',
      icon: ListIndentDecrease,
      shortcut: `${SHIFT}Tab`,
      disabled: !task.parentId,
      onSelect: () => api.outdentTask(id),
    },
    { type: 'separator' },
    { label: 'Связать с задачей…', icon: Link2, onSelect: () => api.setLinkSourceId(id) },
    {
      label: task.done ? 'Вернуть в работу' : 'Отметить завершённой',
      icon: CircleCheck,
      shortcut: 'Space',
      disabled: isParent,
      onSelect: () => api.toggleDone(id),
    },
    { type: 'separator' },
    { label: 'Удалить', icon: Trash, shortcut: 'Del', danger: true, onSelect: () => api.deleteTask(id) },
  ];

  return <Menu items={items} x={contextMenu.x} y={contextMenu.y} onClose={closeContextMenu} minWidth={250} />;
}
