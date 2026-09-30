import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { useGantt } from '../store/useGantt';
import { exportToPlantUML } from '../lib/plantuml';
import Button from './ui/Button';
import Modal from './Modal';

export default function ExportModal({ onClose }: { onClose: () => void }) {
  const { state } = useGantt();
  const [copied, setCopied] = useState(false);
  const puml = useMemo(() => exportToPlantUML(state.tasks, state.dependencies), [state.tasks, state.dependencies]);

  function handleCopy() {
    navigator.clipboard.writeText(puml).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function handleDownload() {
    const blob = new Blob([puml], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gantt.puml';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Modal
      title="Экспорт в PlantUML"
      onClose={onClose}
      footer={
        <>
          <Button icon={copied ? Check : Copy} onClick={handleCopy}>
            {copied ? 'Скопировано' : 'Копировать'}
          </Button>
          <Button variant="primary" icon={Download} onClick={handleDownload}>
            Скачать .puml
          </Button>
        </>
      }
    >
      <pre className="bg-slate-50 p-5 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-700">
        {puml}
      </pre>
    </Modal>
  );
}
