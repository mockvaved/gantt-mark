import { addDays, formatShort, isWeekend } from './dateUtils';
import { sprintEnd, sprintStart, winterBreak } from './sprints';

const daysOff = new Set([
  '2027-02-22', '2027-02-23', '2027-03-08', '2027-05-03', '2027-05-10',
  '2027-06-14', '2027-11-04', '2027-11-05', '2027-12-31',
]);
const shortDays = new Set(['2027-02-20', '2027-04-30', '2027-06-11', '2027-11-03']);

export function isDayOff(iso: string): boolean {
  if (iso === '2027-02-20') return false;
  if (iso >= winterBreak.start && iso <= winterBreak.end) return true;
  return daysOff.has(iso) || isWeekend(iso);
}

// A freeze can coincide with the previous deployment (29 October).
const stages = new Map<string, string>();
const deployments = new Map<string, string>();
for (let n = 153; n <= 177; n++) {
  // Count back from the last working day, including the working Saturday in February.
  let day = sprintEnd(n);
  for (const stage of ['Показ на ПСИ', 'Показ на ПСИ', 'Фиксация поставки для регресса', 'Фича-фриз']) {
    while (isDayOff(day)) day = addDays(day, -1);
    stages.set(day, `${stage} · спринт ${n}`);
    day = addDays(day, -1);
  }

  if (n === 177) break; // No deployment dates published for 2028.
  const handoff = sprintStart(n + 1);
  const duration = n === 173 ? 3 : 7;
  for (let i = 0; i < duration; i++) {
    const prefix = i === 0 ? 'Передача на ПСИ-стенд · ' : '';
    deployments.set(addDays(handoff, i), `${prefix}Пром ${n}`);
  }
}

export function calendarDay(iso: string) {
  const dayOff = isDayOff(iso);
  const note = shortDays.has(iso) ? 'Сокращённый рабочий день' : dayOff ? 'Выходной' : '';
  const title = [formatShort(iso), note, stages.get(iso), deployments.get(iso)].filter(Boolean).join(' · ');
  return { iso, dayOff, title };
}
