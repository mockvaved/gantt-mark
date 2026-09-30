import { useEffect, useRef } from 'react';
import { useGantt } from '../store/useGantt';
import { downloadProject } from '../lib/projectFile';

interface Options {
  /** A modal is open: task shortcuts are off. */
  blocked: boolean;
  dashboardOpen: boolean;
  onToggleDashboard: () => void;
  onShowShortcuts: () => void;
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el?.tagName) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

/**
 * Global keyboard shortcuts. Letter keys are matched by `e.code`, so they
 * work the same on Russian and English layouts.
 */
export function useKeyboardShortcuts(options: Options) {
  const api = useGantt();
  const apiRef = useRef(api);
  apiRef.current = api;
  const optsRef = useRef(options);
  optsRef.current = options;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      const a = apiRef.current;
      const o = optsRef.current;
      const mod = e.metaKey || e.ctrlKey;

      // Saving works from anywhere, even while typing.
      if (mod && e.code === 'KeyS') {
        e.preventDefault();
        downloadProject(a.state);
        return;
      }
      if (isEditable(e.target) || o.blocked || e.altKey) return;

      if (o.dashboardOpen) {
        if (!mod && e.code === 'KeyD') o.onToggleDashboard();
        return;
      }

      const onButton = (e.target as HTMLElement | null)?.tagName === 'BUTTON';
      const sel = a.selectedId;
      const rows = a.rows;
      const idx = sel ? rows.findIndex((r) => r.task.id === sel) : -1;

      if (mod) {
        if (e.code === 'KeyZ') {
          e.preventDefault();
          if (e.shiftKey) a.redo();
          else a.undo();
        } else if (e.code === 'KeyY') {
          e.preventDefault();
          a.redo();
        } else if (e.code === 'KeyD' && sel) {
          e.preventDefault();
          a.duplicateTask(sel);
        } else if (e.key === 'ArrowUp' && sel) {
          e.preventDefault();
          a.moveTaskUp(sel);
        } else if (e.key === 'ArrowDown' && sel) {
          e.preventDefault();
          a.moveTaskDown(sel);
        }
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        o.onShowShortcuts();
        return;
      }
      if (e.code === 'KeyT') {
        a.requestToday();
        return;
      }
      if (e.code === 'KeyD') {
        o.onToggleDashboard();
        return;
      }
      if (e.key === 'Escape') {
        if (a.linkSourceId) a.setLinkSourceId(null);
        else if (sel) a.setSelectedId(null);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (rows.length === 0) return;
        e.preventDefault();
        const next =
          idx === -1
            ? e.key === 'ArrowDown'
              ? 0
              : rows.length - 1
            : Math.min(rows.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)));
        a.setSelectedId(rows[next].task.id);
        return;
      }

      if (!sel) {
        if (e.key === 'Enter' && !onButton) {
          e.preventDefault();
          a.addTask({}, { rename: true });
        }
        return;
      }

      const row = rows[idx];
      switch (e.key) {
        case 'Enter':
          if (onButton) return;
          e.preventDefault();
          if (e.shiftKey) a.addSubtask(sel, { selectChild: true, rename: true });
          else a.insertTaskAfter(sel);
          break;
        case 'F2':
          e.preventDefault();
          a.setRenamingId(sel);
          break;
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          a.deleteTask(sel);
          break;
        case ' ':
          if (onButton) return;
          e.preventDefault();
          a.toggleDone(sel);
          break;
        case 'Tab':
          if (onButton) return;
          e.preventDefault();
          if (e.shiftKey) a.outdentTask(sel);
          else a.indentTask(sel);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (row?.hasChildren && !row.task.collapsed) a.setCollapsed(sel, true);
          else if (row?.task.parentId && rows.some((r) => r.task.id === row.task.parentId)) {
            a.setSelectedId(row.task.parentId);
          }
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (row?.hasChildren && row.task.collapsed) a.setCollapsed(sel, false);
          else if (row?.hasChildren && rows[idx + 1]) a.setSelectedId(rows[idx + 1].task.id);
          break;
      }
    }

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
