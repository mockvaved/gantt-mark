import type { Task, Dependency } from '../types';
import { newId } from './id';
import { addDays } from './dateUtils';
import { REF_SPRINT_START } from './sprints';

export function buildDemo(): { tasks: Task[]; dependencies: Dependency[] } {
  const planning = newId();
  const reqs = newId();
  const backlog = newId();

  const mvp = newId();
  const backend = newId();
  const frontend = newId();
  const codeFreeze = newId();

  const testing = newId();
  const qa = newId();
  const release = newId();

  const d = (n: number) => addDays(REF_SPRINT_START, n);

  const tasks: Task[] = [
    { id: planning, title: 'Аналитика и планирование', start: d(0), end: d(4), rollup: 'auto', parentId: null },
    { id: reqs, title: 'Сбор требований', start: d(0), end: d(3), parentId: planning, assignee: 'Аня', stream: 'Продукт' },
    { id: backlog, title: 'Приоритизация backlog', start: d(2), end: d(4), parentId: planning, assignee: 'Игорь', stream: 'Продукт' },

    { id: mvp, title: 'Разработка MVP', start: d(4), end: d(18), rollup: 'auto', parentId: null },
    { id: backend, title: 'Бэкенд API', start: d(4), end: d(17), parentId: mvp, assignee: 'Сергей', stream: 'Backend' },
    { id: frontend, title: 'Фронтенд', start: d(7), end: d(18), parentId: mvp, assignee: 'Мария', stream: 'Frontend' },
    { id: codeFreeze, title: 'Код-фриз', start: d(18), end: d(18), milestone: true, parentId: mvp },

    { id: testing, title: 'Тестирование и релиз', start: d(18), end: d(23), rollup: 'auto', parentId: null },
    { id: qa, title: 'QA smoke-тестирование', start: d(18), end: d(22), parentId: testing, assignee: 'Ольга', stream: 'QA' },
    { id: release, title: 'Релиз', start: d(23), end: d(23), milestone: true, parentId: testing },
  ];

  const dependencies: Dependency[] = [
    { id: newId(), from: reqs, to: backlog, type: 'FS' },
    { id: newId(), from: backend, to: frontend, type: 'SS' },
    { id: newId(), from: frontend, to: codeFreeze, type: 'FS' },
    { id: newId(), from: codeFreeze, to: qa, type: 'FS' },
    { id: newId(), from: qa, to: release, type: 'FS' },
  ];

  return { tasks, dependencies };
}

export { REF_SPRINT_START };
