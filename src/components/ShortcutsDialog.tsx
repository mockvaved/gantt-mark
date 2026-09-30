import { Keyboard } from 'lucide-react';
import { MOD, SHIFT } from '../lib/platform';
import Modal from './Modal';

const GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: 'Задачи',
    items: [
      ['Enter', 'Новая задача под выбранной'],
      [`${SHIFT}Enter`, 'Новая подзадача'],
      ['F2 / двойной клик', 'Переименовать'],
      ['Space', 'Отметить завершённой'],
      [`${MOD}D`, 'Дублировать'],
      ['Delete', 'Удалить'],
    ],
  },
  {
    title: 'Структура',
    items: [
      ['Tab', 'Вложить в задачу выше'],
      [`${SHIFT}Tab`, 'Вынести на уровень выше'],
      [`${MOD}↑ / ${MOD}↓`, 'Переместить выше / ниже'],
      ['← / →', 'Свернуть / развернуть'],
      ['Перетаскивание строки', 'Порядок и вложенность'],
    ],
  },
  {
    title: 'Навигация и вид',
    items: [
      ['↑ / ↓', 'Предыдущая / следующая задача'],
      ['Esc', 'Снять выделение, отменить связывание или перетаскивание'],
      ['T', 'К сегодняшнему дню'],
      [`${MOD}колесо`, 'Масштаб диаграммы'],
      ['D', 'Дашборд'],
      ['?', 'Эта подсказка'],
    ],
  },
  {
    title: 'История и файл',
    items: [
      [`${MOD}Z`, 'Отменить'],
      [`${MOD}${SHIFT}Z`, 'Повторить'],
      [`${MOD}S`, 'Сохранить проект в файл'],
    ],
  },
];

export default function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title={
        <span className="flex items-center gap-2">
          <Keyboard size={16} className="text-indigo-500" />
          Горячие клавиши
        </span>
      }
      onClose={onClose}
      width={720}
    >
      <div className="grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2">
        {GROUPS.map((g) => (
          <div key={g.title} className="flex flex-col gap-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g.title}</h3>
            {g.items.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 text-sm">
                <span className="text-slate-600">{v}</span>
                <kbd className="flex-shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-sans text-xs font-semibold whitespace-nowrap text-slate-600 ring-1 ring-slate-200">
                  {k}
                </kbd>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Modal>
  );
}
