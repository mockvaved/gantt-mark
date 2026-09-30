import type { Task, Dependency } from '../types';
import { newId } from './id';
import { addDays, todayISO } from './dateUtils';
import { sprintNumberForDate, sprintStart } from './sprints';

export function buildDemo(): { tasks: Task[]; dependencies: Dependency[] } {
  const planning = newId();
  const reqs = newId();
  const backlog = newId();

  const mvp = newId();
  const backend = newId();
  const frontend = newId();
  const design = newId();
  const codeFreeze = newId();

  const testing = newId();
  const qa = newId();
  const release = newId();

  // Anchor the demo a week before the current sprint so it has history,
  // work in progress and upcoming tasks relative to today.
  const base = addDays(sprintStart(sprintNumberForDate(todayISO())), -7);
  const d = (n: number) => addDays(base, n);

  const tasks: Task[] = [
    { id: planning, title: 'Аналитика и планирование', start: d(0), end: d(4), rollup: 'auto', parentId: null },
    { id: reqs, title: 'Сбор требований', start: d(0), end: d(2), parentId: planning, assignee: 'Аня', stream: 'Продукт', done: true },
    { id: backlog, title: 'Приоритизация backlog', start: d(3), end: d(4), parentId: planning, teams: ['Продукт'], stream: 'Продукт' },

    { id: mvp, title: 'Разработка MVP', start: d(4), end: d(18), rollup: 'auto', parentId: null },
    { id: backend, title: 'Бэкенд API', start: d(5), end: d(16), parentId: mvp, teams: ['Платформа'], stream: 'Backend' },
    { id: design, title: 'Дизайн интерфейсов', start: d(5), end: d(9), parentId: mvp, assignee: 'Сергей', stream: 'Frontend' },
    { id: frontend, title: 'Фронтенд', start: d(7), end: d(17), parentId: mvp, assignee: 'Мария', stream: 'Frontend' },
    { id: codeFreeze, title: 'Код-фриз', start: d(18), end: d(18), milestone: true, parentId: mvp },

    { id: testing, title: 'Тестирование и релиз', start: d(18), end: d(23), rollup: 'auto', parentId: null },
    { id: qa, title: 'QA smoke-тестирование', start: d(18), end: d(22), parentId: testing, teams: ['QA'], stream: 'QA' },
    { id: release, title: 'Релиз', start: d(23), end: d(23), milestone: true, parentId: testing },
  ];

  const dependencies: Dependency[] = [
    { id: newId(), from: reqs, to: backlog, type: 'FS' },
    { id: newId(), from: backlog, to: backend, type: 'FS' },
    { id: newId(), from: backend, to: frontend, type: 'SS' },
    { id: newId(), from: design, to: frontend, type: 'SS' },
    { id: newId(), from: frontend, to: codeFreeze, type: 'FS' },
    { id: newId(), from: codeFreeze, to: qa, type: 'FS' },
    { id: newId(), from: qa, to: release, type: 'FS' },
  ];

  return { tasks, dependencies };
}

