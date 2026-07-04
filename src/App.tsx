import { useRef, useState } from 'react';
import { GanttProvider } from './store/GanttContext';
import Topbar from './components/Topbar';
import TaskTree from './components/TaskTree';
import GanttChart from './components/GanttChart';
import Inspector from './components/Inspector';
import ExportModal from './components/ExportModal';
import UndoToast from './components/UndoToast';

function GanttWorkspace() {
  const treeScrollRef = useRef<HTMLDivElement>(null);
  const chartScrollRef = useRef<HTMLDivElement>(null);
  const syncingRef = useRef<'tree' | 'chart' | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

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
      <Topbar onExport={() => setExportOpen(true)} />
      <div className="flex flex-1 overflow-hidden">
        <TaskTree scrollRef={treeScrollRef} onScroll={onTreeScroll} />
        <GanttChart scrollRef={chartScrollRef} onScroll={onChartScroll} />
        <Inspector />
      </div>
      {exportOpen && <ExportModal onClose={() => setExportOpen(false)} />}
      <UndoToast />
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
