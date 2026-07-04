import type { GanttState } from '../types';

const PROJECT_FILE_VERSION = 1;

export function serializeProject(state: GanttState): string {
  return JSON.stringify({ version: PROJECT_FILE_VERSION, ...state }, null, 2);
}

export function parseProjectFile(text: string): GanttState | null {
  try {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.tasks)) return null;
    return {
      tasks: data.tasks,
      dependencies: Array.isArray(data.dependencies) ? data.dependencies : [],
      dayWidth: typeof data.dayWidth === 'number' ? data.dayWidth : 32,
    };
  } catch {
    return null;
  }
}
