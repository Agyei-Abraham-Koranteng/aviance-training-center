import React, { useEffect, useRef, useState } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import {
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Clock,
  Ban,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, children, disabled, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 font-semibold rounded-lg transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--aviance-cyan)] disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer select-none';
    const variants: Record<string, string> = {
      primary:
        'bg-[var(--aviance-blue)] text-white hover:bg-[#1e3778] shadow-[0_1px_2px_rgba(23,43,77,0.12)] active:scale-[0.985]',
      secondary:
        'bg-[var(--aviance-cyan)] text-white hover:bg-[#0094b6] shadow-[0_1px_2px_rgba(0,176,216,0.18)] active:scale-[0.985]',
      success:
        'bg-[var(--aviance-green)] text-[var(--aviance-navy)] hover:bg-[#71ad35] font-bold active:scale-[0.985]',
      outline:
        'border border-slate-200 bg-white text-[var(--aviance-navy)] hover:bg-slate-50 hover:border-slate-300 active:scale-[0.985]',
      ghost: 'text-[var(--aviance-navy)] hover:bg-slate-100/80 active:scale-[0.985]',
      danger: 'bg-red-600 text-white hover:bg-red-700 active:scale-[0.985]',
    };
    const sizes: Record<string, string> = {
      sm: 'min-h-[40px] sm:min-h-0 sm:h-9 px-3.5 text-xs',
      md: 'min-h-[44px] sm:min-h-0 sm:h-10 px-4 text-sm',
      lg: 'min-h-[48px] sm:min-h-0 sm:h-11 px-6 text-sm',
    };
    return (
      <button ref={ref} disabled={disabled || loading} className={cn(base, variants[variant], sizes[size], className)} {...props}>
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export const Card: React.FC<{
  className?: string;
  children: React.ReactNode;
  hoverable?: boolean;
}> = ({ className, children, hoverable = false }) => (
  <div
    className={cn(
      'bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(23,43,77,0.03)]',
      hoverable && 'transition-all duration-200 hover:border-[var(--aviance-cyan)]/70 hover:shadow-[0_6px_18px_rgba(23,43,77,0.06)]',
      className
    )}
  >
    {children}
  </div>
);

export const PageHeader: React.FC<{
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, description, actions }) => (
  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
    <div className="min-w-0">
      {eyebrow && (
        <p className="text-xs font-semibold tracking-wide text-[var(--aviance-cyan)] uppercase">{eyebrow}</p>
      )}
      <h1 className="text-2xl sm:text-[26px] font-bold font-display text-[var(--aviance-navy)] tracking-tight mt-0.5 [text-wrap:balance]">
        {title}
      </h1>
      {description && <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full min-h-[44px] sm:min-h-0 sm:h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-[var(--aviance-navy)] placeholder:text-slate-400 focus:outline-none focus:border-[var(--aviance-cyan)] focus:ring-2 focus:ring-[var(--aviance-cyan)]/20 disabled:bg-slate-50 disabled:text-slate-500 transition-colors',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-[var(--aviance-navy)] placeholder:text-slate-400 focus:outline-none focus:border-[var(--aviance-cyan)] focus:ring-2 focus:ring-[var(--aviance-cyan)]/20 disabled:bg-slate-50 transition-colors',
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'w-full min-h-[44px] sm:min-h-0 sm:h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-[var(--aviance-navy)] focus:outline-none focus:border-[var(--aviance-cyan)] focus:ring-2 focus:ring-[var(--aviance-cyan)]/20 disabled:bg-slate-50 transition-colors',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const normalized = (status || '').toLowerCase();
  let tone = 'text-slate-600 bg-slate-100/80 border-slate-200/80';
  let Icon = Info;
  if (['active', 'published', 'completed', 'valid', 'present', 'passed', 'responded'].includes(normalized)) {
    tone = 'text-[#3c6a10] bg-[#80C040]/12 border-[#80C040]/25';
    Icon = CheckCircle2;
  } else if (['suspended', 'absent', 'revoked', 'failed', 'cancelled'].includes(normalized)) {
    tone = 'text-red-700 bg-red-50 border-red-200/80';
    Icon = normalized === 'suspended' || normalized === 'revoked' ? Ban : AlertTriangle;
  } else if (['late', 'draft', 'in_review', 'scheduled'].includes(normalized)) {
    tone = 'text-amber-800 bg-amber-50 border-amber-200/80';
    Icon = Clock;
  } else if (['invited', 'in_progress', 'new', 'assigned', 'excused'].includes(normalized)) {
    tone = 'text-[var(--aviance-blue)] bg-[#284898]/8 border-[#284898]/20';
    Icon = Info;
  }

  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize whitespace-nowrap', tone)}>
      <Icon className="w-3 h-3 shrink-0" />
      <span>{(status || 'unknown').replace(/_/g, ' ')}</span>
    </span>
  );
};

export const Tabs: React.FC<{
  tabs: Array<{ id: string; label: string; count?: number; icon?: React.ReactNode }>;
  activeTab: string;
  onChange: (id: string) => void;
  layoutId?: string;
  className?: string;
}> = ({ tabs, activeTab, onChange, layoutId = 'aviance-tabs', className }) => (
  <div
    className={cn(
      'flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-xl overflow-x-auto max-w-full shadow-[0_1px_2px_rgba(23,43,77,0.03)]',
      className
    )}
    role="tablist"
  >
    {tabs.map((tab) => {
      const isActive = activeTab === tab.id;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(tab.id)}
          className={cn(
            'relative px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer min-h-[38px]',
            isActive ? 'text-white' : 'text-slate-600 hover:text-[var(--aviance-navy)] hover:bg-slate-50'
          )}
        >
          {isActive && (
            <motion.span
              layoutId={layoutId}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 bg-[var(--aviance-blue)] rounded-lg"
            />
          )}
          <span className="relative z-10 inline-flex items-center gap-1.5">
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span
                className={cn(
                  'font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums',
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                )}
              >
                {tab.count}
              </span>
            )}
          </span>
        </button>
      );
    })}
  </div>
);

export const DropdownMenu: React.FC<{
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: 'left' | 'right';
}> = ({ trigger, children, align = 'right' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <div className="relative inline-block" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            onClick={() => setOpen(false)}
            className={cn(
              'absolute mt-2 min-w-[200px] bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5',
              align === 'right' ? 'right-0' : 'left-0'
            )}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const Tooltip: React.FC<{ content: string; children: React.ReactNode }> = ({ content, children }) => (
  <span className="group/tip relative inline-flex">
    {children}
    <span
      role="tooltip"
      className="pointer-events-none opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1 rounded-md bg-[var(--aviance-navy)] text-white text-[11px] font-medium whitespace-nowrap shadow-md z-50"
    >
      {content}
    </span>
  </span>
);

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('aviance-skeleton rounded-xl', className)} />
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-slate-200 rounded-2xl bg-white">
    <div className="w-12 h-12 rounded-xl bg-[var(--aviance-bg)] text-[var(--aviance-blue)] flex items-center justify-center mb-4 border border-slate-200/70">
      {icon}
    </div>
    <h3 className="text-base font-bold text-[var(--aviance-navy)]">{title}</h3>
    <p className="text-sm text-slate-500 mt-1 max-w-md leading-relaxed">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ModalDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidthClass = 'max-w-xl' }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#172B4D]/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.99 }}
            transition={{ duration: 0.18 }}
            className={cn(
              'w-full bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col',
              maxWidthClass
            )}
          >
            {/* Mobile bottom-sheet handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-200" />
            </div>
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">{title}</h2>
                {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 -mr-1.5 text-slate-400 hover:text-[var(--aviance-navy)] hover:bg-slate-100 rounded-lg transition-colors"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 sm:p-6 overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export const Drawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => (
  <AnimatePresence>
    {open && (
      <div
        className="fixed inset-0 z-50 flex justify-end bg-[#172B4D]/45 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="w-full max-w-lg bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col"
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">{title}</h2>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-[var(--aviance-navy)] hover:bg-slate-100 rounded-lg"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6 flex-1 overflow-y-auto">{children}</div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  loading?: boolean;
}> = ({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', confirmVariant = 'primary', loading }) => (
  <ModalDialog open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
    <p className="text-sm text-slate-600 leading-relaxed">{message}</p>
    <div className="mt-6 flex items-center justify-end gap-3">
      <Button variant="outline" onClick={onClose} disabled={loading}>
        Cancel
      </Button>
      <Button variant={confirmVariant} onClick={onConfirm} loading={loading}>
        {confirmLabel}
      </Button>
    </div>
  </ModalDialog>
);

export const Pagination: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}> = ({ page, totalPages, totalItems, pageSize, onPageChange }) => {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
      <p className="tabular-nums">
        Showing <span className="font-semibold text-[var(--aviance-navy)]">{start}</span>–
        <span className="font-semibold text-[var(--aviance-navy)]">{end}</span> of{' '}
        <span className="font-semibold text-[var(--aviance-navy)]">{totalItems}</span> records
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 font-medium"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>
        <span className="px-2.5 font-mono tabular-nums text-[var(--aviance-navy)] font-semibold">
          {page} / {Math.max(1, totalPages)}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1 font-medium"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const UnsavedChangesBanner: React.FC<{ visible: boolean; message?: string }> = ({
  visible,
  message = 'You have unsaved changes. Remember to save or publish before leaving.',
}) => {
  if (!visible) return null;
  return (
    <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 flex items-center gap-2">
      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
      <span>{message}</span>
    </div>
  );
};

export const AccordionItem: React.FC<{
  question: string;
  answer: string;
  isOpen: boolean;
  onToggle: () => void;
}> = ({ question, answer, isOpen, onToggle }) => (
  <Card className="overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isOpen}
      className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors cursor-pointer"
    >
      <span className="text-sm font-bold text-[var(--aviance-navy)]">{question}</span>
      <ChevronDown
        className={cn('w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200', isOpen && 'rotate-180 text-[var(--aviance-blue)]')}
      />
    </button>
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="overflow-hidden"
        >
          <div className="px-5 sm:px-6 pb-5 pt-2 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
            {answer}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  </Card>
);

export const UserAvatar: React.FC<{
  name: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}> = ({ name, avatarUrl, size = 'md', className }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const initials = (name || 'U')
    .trim()
    .split(/\s+/)
    .map((part) => part[0] || '')
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const sizeMap: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
    xs: 'w-7 h-7 text-[11px] rounded-md',
    sm: 'w-9 h-9 text-xs rounded-lg',
    md: 'w-11 h-11 text-sm rounded-xl',
    lg: 'w-16 h-16 text-lg rounded-2xl',
    xl: 'w-24 h-24 sm:w-28 sm:h-28 text-2xl rounded-2xl',
  };

  if (avatarUrl && !imgError) {
    return (
      <div
        className={cn(
          'relative overflow-hidden bg-slate-100 border border-slate-200/80 shrink-0 select-none',
          sizeMap[size],
          className
        )}
      >
        <img
          src={avatarUrl}
          alt={`${name} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'bg-[var(--aviance-blue)] text-white font-bold flex items-center justify-center shrink-0 select-none',
        sizeMap[size],
        className
      )}
      aria-label={name}
    >
      {initials || 'U'}
    </div>
  );
};

