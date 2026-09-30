import type { ComponentProps, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md';

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Square button with only the icon; pass `aria-label`/`title` for a name. */
  iconOnly?: boolean;
  /** Toggle buttons: rendered as "on". */
  pressed?: boolean;
  trailing?: ReactNode;
}

const BASE =
  'inline-flex flex-shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap select-none transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 disabled:pointer-events-none disabled:opacity-40';

const SIZES: Record<ButtonSize, string> = {
  xs: 'h-6 px-2 text-xs',
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-8 px-3 text-sm',
};

const ICON_ONLY: Record<ButtonSize, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-8 w-8',
};

const ICON_SIZE: Record<ButtonSize, number> = { xs: 13, sm: 14, md: 16 };

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-500 active:bg-indigo-700',
  secondary:
    'bg-white text-slate-700 shadow-xs ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-900 hover:ring-slate-300 active:bg-slate-100',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200/70',
  danger: 'bg-white text-red-600 ring-1 ring-inset ring-red-200 hover:bg-red-50 hover:ring-red-300 active:bg-red-100',
};

const PRESSED = 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200 hover:bg-indigo-100 hover:text-indigo-800';

export default function Button({
  variant = 'secondary',
  size = 'md',
  icon: Icon,
  iconOnly,
  pressed,
  trailing,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={`${BASE} ${iconOnly ? ICON_ONLY[size] : SIZES[size]} ${pressed ? PRESSED : VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon size={ICON_SIZE[size]} strokeWidth={2} className="flex-shrink-0" />}
      {!iconOnly && children}
      {trailing}
    </button>
  );
}
