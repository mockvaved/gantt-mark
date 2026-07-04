import { addDays, diffDays } from './dateUtils';

export const SPRINT_LENGTH = 14;
export const REF_SPRINT_NUMBER = 140;
export const REF_SPRINT_START = '2026-06-29';

export function sprintStart(n: number): string {
  return addDays(REF_SPRINT_START, (n - REF_SPRINT_NUMBER) * SPRINT_LENGTH);
}

export function sprintEnd(n: number): string {
  return addDays(sprintStart(n), SPRINT_LENGTH - 1);
}

export function sprintNumberForDate(dateISO: string): number {
  const days = diffDays(REF_SPRINT_START, dateISO);
  return REF_SPRINT_NUMBER + Math.floor(days / SPRINT_LENGTH);
}

export interface SprintInfo {
  n: number;
  start: string;
  end: string;
}

export function sprintsInRange(startISO: string, endISO: string): SprintInfo[] {
  const startN = sprintNumberForDate(startISO);
  const endN = sprintNumberForDate(endISO);
  const out: SprintInfo[] = [];
  for (let n = startN; n <= endN; n++) {
    out.push({ n, start: sprintStart(n), end: sprintEnd(n) });
  }
  return out;
}
