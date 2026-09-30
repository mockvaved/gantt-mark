import type { LucideIcon } from 'lucide-react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  title?: string;
}

export default function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'sm',
  className = '',
  stretch,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentedOption<T>[];
  size?: 'xs' | 'sm';
  className?: string;
  /** Items share the full width equally. */
  stretch?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      className={`inline-flex rounded-lg bg-slate-100 p-0.5 ring-1 ring-inset ring-slate-200/70 ${stretch ? 'flex w-full' : ''} ${className}`}
    >
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 ${
              size === 'xs' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-xs'
            } ${stretch ? 'flex-1' : ''} ${
              active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {Icon && <Icon size={size === 'xs' ? 12 : 13} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
