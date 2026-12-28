import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'save' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  count?: number;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'ssn-btn-primary',
  save: 'ssn-btn-save',
  secondary: 'ssn-btn-secondary',
  ghost: 'ssn-btn-ghost',
  danger: 'ssn-btn-danger',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-3.5 text-xs gap-1.5 rounded-lg',
};

/**
 * Botão institucional padronizado ("Do Casarão à Grade").
 * Cinco variantes semânticas: primary, save, secondary, ghost e danger.
 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      size = 'md',
      loading = false,
      count,
      leftIcon,
      rightIcon,
      disabled,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={`ssn-btn-press inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 cursor-pointer ${VARIANT_CLASS[variant]} ${SIZE_CLASS[size]} ${className}`}
        {...rest}
      >
        {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : leftIcon}
        <span>{children}</span>
        {typeof count === 'number' && count > 0 && (
          <span
            className={`font-mono-code text-[10px] px-1.5 py-0.5 leading-none rounded tabular-nums font-bold ${
              variant === 'save'
                ? 'bg-[#111D13]/15 text-[#111D13]'
                : variant === 'primary' || variant === 'danger'
                ? 'bg-white/20 text-white'
                : 'bg-[var(--paper-2)] text-[var(--ink-1)]'
            }`}
          >
            {count}
          </span>
        )}
        {rightIcon}
      </button>
    );
  }
);
Button.displayName = 'Button';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  ariaLabel?: string;
}

interface SegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  role?: 'radiogroup' | 'tablist';
  className?: string;
  buttonClassName?: string;
}

/**
 * Controle segmentado padronizado para escolhas curtas (turno, filtro, status).
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = 'radiogroup',
  className = '',
  buttonClassName = '',
}: SegmentedControlProps<T>) {
  const itemRole = role === 'tablist' ? 'tab' : 'radio';
  const containerRef = React.useRef<HTMLDivElement>(null);
  const btnRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [thumb, setThumb] = React.useState<{
    x: number;
    y: number;
    w: number;
    h: number;
    ready: boolean;
  }>({ x: 0, y: 0, w: 0, h: 0, ready: false });

  const measure = React.useCallback(() => {
    const activeBtn = btnRefs.current.get(value);
    if (!activeBtn) return;
    setThumb((prev) => {
      const next = {
        x: activeBtn.offsetLeft,
        y: activeBtn.offsetTop,
        w: activeBtn.offsetWidth,
        h: activeBtn.offsetHeight,
        ready: activeBtn.offsetWidth > 0,
      };
      if (
        prev.x === next.x &&
        prev.y === next.y &&
        prev.w === next.w &&
        prev.h === next.h &&
        prev.ready === next.ready
      ) {
        return prev;
      }
      return next;
    });
  }, [value]);

  React.useLayoutEffect(() => {
    measure();
  }, [measure, options.length]);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      ref={containerRef}
      className={`ssn-segmented ${thumb.ready ? 'has-slider' : ''} ${className}`}
      role={role}
      aria-label={ariaLabel}
    >
      {thumb.ready && (
        <span
          aria-hidden="true"
          className="ssn-segmented-thumb"
          style={{
            width: `${thumb.w}px`,
            height: `${thumb.h}px`,
            transform: `translate3d(${thumb.x}px, ${thumb.y}px, 0)`,
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            ref={(node) => {
              if (node) btnRefs.current.set(opt.id, node);
              else btnRefs.current.delete(opt.id);
            }}
            type="button"
            role={itemRole}
            aria-label={opt.ariaLabel}
            aria-checked={itemRole === 'radio' ? active : undefined}
            aria-selected={itemRole === 'tab' ? active : undefined}
            onClick={() => onChange(opt.id)}
            className={`ssn-segmented-btn relative z-10 inline-flex items-center justify-center gap-1.5 px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              active ? 'is-active' : 'text-[var(--ink-2)] hover:text-[var(--ink-0)]'
            } ${buttonClassName}`}
          >
            {opt.icon}
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span className="font-mono-code text-[10px] opacity-80 tabular-nums">
                ({opt.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

/**
 * Chave acessível Sim / Não para configurações e filtros binários.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="ssn-switch"
      >
        <span className="ssn-switch-thumb" aria-hidden="true" />
      </button>
      <label
        htmlFor={id}
        className={`text-xs leading-tight select-none ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
        onClick={(e) => {
          if (id || disabled) return;
          e.preventDefault();
          onChange(!checked);
        }}
      >
        <span className="block font-semibold text-[var(--ink-0)]">{label}</span>
        {description && <span className="block text-[11px] text-[var(--ink-2)]">{description}</span>}
      </label>
    </div>
  );
};

export type StatusTone = 'neutral' | 'brand' | 'info' | 'warning' | 'danger';

const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  neutral: 'bg-[var(--paper-2)] text-[var(--ink-1)]',
  brand: 'bg-[var(--brand-soft)] text-[var(--brand-2)] dark:text-[#A9D9C0]',
  info: 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200',
  warning: 'bg-[var(--gold-soft)] text-[var(--gold-ink)] dark:text-amber-200',
  danger: 'bg-red-700 text-white dark:bg-red-800 dark:text-red-50',
};

interface StatusBadgeProps {
  tone?: StatusTone;
  label: string;
  icon?: React.ReactNode;
  className?: string;
}

/**
 * Selo semântico sempre acompanhado de texto explícito (nunca apenas cor).
 */
export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  label,
  icon,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap tabular-nums ${STATUS_TONE_CLASS[tone]} ${className}`}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
};
