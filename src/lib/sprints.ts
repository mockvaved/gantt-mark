import { addDays, diffDays } from './dateUtils';

const SPRINT_LENGTH = 14;
// The two-week cadence resumes after the split sprint 153 and the three-week sprint 161.
const anchors = [
  { n: 140, start: '2026-06-29' },
  { n: 154, start: '2027-01-25' },
  { n: 162, start: '2027-05-24' },
];
export const winterBreak = { start: '2026-12-31', end: '2027-01-10' };

export function sprintStart(n: number): string {
  const ref = anchors.findLast((anchor) => anchor.n <= n) ?? anchors[0];
  return addDays(ref.start, (n - ref.n) * SPRINT_LENGTH);
}

export function sprintEnd(n: number): string {
  if (n === 177) return '2027-12-31';
  return addDays(sprintStart(n + 1), -1);
}

// Navigation stays on the preceding sprint during a holiday break.
export function sprintNumberForDate(dateISO: string): number {
  const index = Math.max(0, anchors.findLastIndex((anchor) => anchor.start <= dateISO));
  const ref = anchors[index];
  const n = ref.n + Math.floor(diffDays(ref.start, dateISO) / SPRINT_LENGTH);
  const next = anchors[index + 1];
  return next ? Math.min(n, next.n - 1) : n;
}

export interface SprintInfo {
  n: number;
  start: string;
  end: string;
}

export function sprintPeriods(n: number): SprintInfo[] {
  if (n === 153) {
    return [
      { n, start: sprintStart(n), end: addDays(winterBreak.start, -1) },
      { n, start: addDays(winterBreak.end, 1), end: sprintEnd(n) },
    ];
  }
  return [{ n, start: sprintStart(n), end: sprintEnd(n) }];
}

export function sprintsInRange(startISO: string, endISO: string): SprintInfo[] {
  const startN = sprintNumberForDate(startISO);
  const endN = sprintNumberForDate(endISO);
  const out: SprintInfo[] = [];
  for (let n = startN; n <= endN; n++) {
    for (const period of sprintPeriods(n)) {
      if (period.start <= endISO && period.end >= startISO) out.push(period);
    }
  }
  return out;
}
