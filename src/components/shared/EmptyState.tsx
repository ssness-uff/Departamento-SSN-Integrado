import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Estado vazio padronizado no Design System SSN/UFF.
 * Adapta-se automaticamente aos 3 temas (Botânico, Papel, Grade) e modo escuro.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-[var(--radius-card)] border border-dashed border-[var(--line-2)] bg-[var(--paper-1)] ${
        compact ? 'px-4 py-6 gap-1.5' : 'px-6 py-10 gap-2'
      } ${className}`}
    >
      <div
        className={`flex items-center justify-center rounded-full bg-[var(--paper-2)] text-[var(--ink-2)] ${
          compact ? 'w-9 h-9 mb-0.5' : 'w-11 h-11 mb-1'
        }`}
      >
        {icon || <Inbox className={compact ? 'w-4 h-4' : 'w-5 h-5'} />}
      </div>
      <div className={`font-semibold text-[var(--ink-0)] ${compact ? 'text-xs' : 'text-sm'}`}>
        {title}
      </div>
      {description && (
        <p className="text-xs text-[var(--ink-2)] max-w-md leading-relaxed">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
};

interface LoadingSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Skeleton institucional de carregamento usando var(--paper-2) + shimmer CSS.
 */
export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ rows = 4, className = '' }) => {
  return (
    <div
      className={`rounded-[var(--radius-card)] border border-[var(--line-1)] bg-[var(--paper-1)] p-4 space-y-3 ${className}`}
      aria-busy="true"
      aria-label="Carregando dados"
    >
      <div className="ssn-skeleton h-4 w-1/3" />
      <div className="space-y-2">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="ssn-skeleton h-9 w-full"
            style={{ opacity: Math.max(0.45, 1 - idx * 0.12) }}
          />
        ))}
      </div>
    </div>
  );
};
