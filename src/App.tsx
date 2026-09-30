import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import { GanttProvider } from './store/GanttContext';
import { useGantt } from './store/useGantt';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import Topbar from './components/Topbar';
import TaskTree from './components/TaskTree';
import GanttChart from './components/GanttChart';
import Inspector from './components/Inspector';
import Dashboard from './components/Dashboard';
import ExportModal from './components/ExportModal';
import ShortcutsDialog from './components/ShortcutsDialog';
import TaskContextMenu from './components/TaskContextMenu';
import Toast from './components/Toast';
import Button from './components/ui/Button';

function LinkBanner() {
  const { linkSourceId, setLinkSourceId, state } = useGantt();
  if (!linkSourceId) return null;
  const source = state.tasks.find((t) => t.id === linkSourceId);
  return (
    <div className="animate-pop absolute top-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2.5 rounded-xl bg-amber-50 py-1.5 pr-1.5 pl-3 text-sm text-amber-900 shadow-lg ring-1 ring-amber-200">
      <Link2 size={15} className="text-amber-600" />
      <span>
        Связь от <b className="font-semibold">«{source?.title}»</b>: кликните по задаче-преемнику
      </span>
      <Button size="xs" variant="ghost" onClick={() => setLinkSourceId(null)} className="text-amber-800 hover:bg-amber-100">
        Отмена · Esc
      </Button>
    </div>
  );
}

function GanttWorkspace() {
  const treeScrollRef = useRef<HTMLDivElement>(null);
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<'tree' | 'chart' | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [bottomInset, setBottomInset] = useState(0);

  const toggleDashboard = useCallback(() => setDashboardOpen((v) => !v), []);
  const closeDashboard = useCallback(() => setDashboardOpen(false), []);

  useKeyboardShortcuts({
    blocked: exportOpen || shortcutsOpen,
    dashboardOpen,
    onToggleDashboard: toggleDashboard,
    onShowShortcuts: () => setShortcutsOpen(true),
  });

  // The chart has a horizontal scrollbar and the tree doesn't: pad the tree by
  // the scrollbar height so both panes can scroll the same distance.
  useLayoutEffect(() => {
    const el = chartScrollRef.current;
    if (!el) return;
    const measure = () => setBottomInset(el.offsetHeight - el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);

  function onTreeScroll() {
    if (syncingRef.current === 'chart') {
      syncingRef.current = null;
      return;
    }
    if (!treeScrollRef.current || !chartScrollRef.current) return;
    syncingRef.current = 'tree';
    chartScrollRef.current.scrollTop = treeScrollRef.current.scrollTop;
  }

  function onChartScroll() {
    if (syncingRef.current === 'tree') {
      syncingRef.current = null;
      return;
    }
    if (!treeScrollRef.current || !chartScrollRef.current) return;
    syncingRef.current = 'chart';
    treeScrollRef.current.scrollTop = chartScrollRef.current.scrollTop;
  }

  return (
    <div className="flex h-screen flex-col bg-slate-100">
      <Topbar
        onExport={() => setExportOpen(true)}
        onToggleDashboard={toggleDashboard}
        dashboardOpen={dashboardOpen}
        onShowShortcuts={() => setShortcutsOpen(true)}
      />
      <Dashboard open={dashboardOpen} onClose={closeDashboard} />
      <div className="relative flex flex-1 overflow-hidden">
        <TaskTree scrollRef={treeScrollRef} onScroll={onTreeScroll} bottomInset={bottomInset} />
        <GanttChart scrollRef={chartScrollRef} onScroll={onChartScroll} />
        <Inspector />
        <LinkBanner />
      </div>
      <TaskContextMenu />
      {exportOpen && <ExportModal onClose={() => setExportOpen(false)} />}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <GanttProvider>
      <GanttWorkspace />
    </GanttProvider>
  );
}
