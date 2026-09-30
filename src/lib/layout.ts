export const ROW_HEIGHT = 40;
export const TREE_WIDTH = 340;
export const HEADER_HEIGHT = 56; // sprint row + day row
export const SPRINT_ROW_HEIGHT = 26;
export const DAY_ROW_HEIGHT = 30;
export const MIN_DAY_WIDTH = 14;
export const MAX_DAY_WIDTH = 80;

const PALETTE = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#65a30d',
  '#ea580c',
];

export function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
