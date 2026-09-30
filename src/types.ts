export type DepType = 'FS' | 'SS' | 'FF' | 'SF';
export type Rollup = 'free' | 'auto';

export interface Task {
  id: string;
  title: string;
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  parentId?: string | null;
  milestone?: boolean;
  done?: boolean;
  collapsed?: boolean;
  rollup?: Rollup;
  assignee?: string;
  teams?: string[];
  comment?: string;
  stream?: string;
}

export interface Dependency {
  id: string;
  from: string; // predecessor task id
  to: string; // successor task id
  type: DepType;
}

export interface GanttState {
  tasks: Task[];
  dependencies: Dependency[];
  dayWidth: number;
}
