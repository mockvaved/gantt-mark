import { X } from 'lucide-react';
import { colorForName, initials } from '../../lib/layout';

export function Avatar({ name, size = 20, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex flex-shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white ${className}`}
      style={{ background: colorForName(name), width: size, height: size, fontSize: Math.round(size * 0.42) }}
      title={name}
    >
      {initials(name)}
    </span>
  );
}

export function TeamPill({
  name,
  size = 'sm',
  onRemove,
}: {
  name: string;
  size?: 'xs' | 'sm';
  onRemove?: () => void;
}) {
  const color = colorForName(name);
  return (
    <span
      className={`inline-flex max-w-full flex-shrink-0 items-center gap-1 rounded-full font-semibold ${
        size === 'xs' ? 'px-1.5 py-px text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${onRemove ? 'pr-0.5' : ''}`}
      style={{ background: `${color}1a`, color, boxShadow: `inset 0 0 0 1px ${color}33` }}
      title={name}
    >
      <span className="truncate">{name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10"
          title="Убрать команду"
        >
          <X size={10} strokeWidth={2.5} />
        </button>
      )}
    </span>
  );
}
