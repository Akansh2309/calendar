import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, AnimatePresence } from 'framer-motion';
import { Check, AlertCircle } from 'lucide-react';

/**
 * 1. SquashToggle
 * Knob stretches horizontally as it slides across the track, then settles cleanly round.
 */
interface SquashToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
}

export const SquashToggle: React.FC<SquashToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  id,
}) => {
  const [animSeq, setAnimSeq] = useState(0);

  const handleToggle = () => {
    if (disabled) return;
    setAnimSeq((s) => s + 1);
    onChange(!checked);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleToggle}
      className={`relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 ${
        disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: checked ? 'var(--accent)' : 'var(--border-strong)',
      }}
    >
      <motion.span
        key={animSeq}
        initial={false}
        animate={{
          x: checked ? 18 : 0,
          scaleX: animSeq === 0 ? 1 : [1, 1.42, 0.9, 1],
          scaleY: animSeq === 0 ? 1 : [1, 0.78, 1.07, 1],
        }}
        transition={{
          x: { type: 'spring', stiffness: 520, damping: 32, mass: 0.75 },
          scaleX: { duration: 0.32, times: [0, 0.32, 0.72, 1], ease: 'easeOut' },
          scaleY: { duration: 0.32, times: [0, 0.32, 0.72, 1], ease: 'easeOut' },
        }}
        style={{
          originX: checked ? 0.25 : 0.75,
        }}
        className="block h-[18px] w-[18px] rounded-full bg-white shadow-sm"
      />
    </button>
  );
};

/**
 * 2. GlideTabs
 * Active pill where the leading edge advances first and the trailing edge catches up.
 */
export interface GlideTabOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
}

interface GlideTabsProps<T extends string> {
  options: GlideTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function GlideTabs<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
}: GlideTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const prevIndexRef = useRef<number>(options.findIndex((o) => o.value === value));

  const leftEdge = useMotionValue(0);
  const rightEdge = useMotionValue(0);
  const [ready, setReady] = useState(false);

  const leftSpring = useSpring(leftEdge, { stiffness: 420, damping: 34, mass: 0.7 });
  const rightSpring = useSpring(rightEdge, { stiffness: 420, damping: 34, mass: 0.7 });

  const [pillWidth, setPillWidth] = useState(0);
  const [pillLeft, setPillLeft] = useState(0);

  // Sync springs -> reactive CSS coordinates for true asymmetric edge motion
  useEffect(() => {
    const unsubL = leftSpring.on('change', (l) => {
      setPillLeft(l);
      setPillWidth(Math.max(8, rightSpring.get() - l));
    });
    const unsubR = rightSpring.on('change', (r) => {
      setPillWidth(Math.max(8, r - leftSpring.get()));
    });
    return () => {
      unsubL();
      unsubR();
    };
  }, [leftSpring, rightSpring]);

  useLayoutEffect(() => {
    const el = tabRefs.current[value];
    if (!el) return;

    const targetLeft = el.offsetLeft;
    const targetRight = el.offsetLeft + el.offsetWidth;
    const nextIdx = options.findIndex((o) => o.value === value);
    const prevIdx = prevIndexRef.current;

    if (!ready) {
      leftEdge.jump(targetLeft);
      rightEdge.jump(targetRight);
      setPillLeft(targetLeft);
      setPillWidth(targetRight - targetLeft);
      setReady(true);
      prevIndexRef.current = nextIdx;
      return;
    }

    const movingRight = nextIdx > prevIdx;
    prevIndexRef.current = nextIdx;

    if (movingRight) {
      // Front (right) edge jumps ahead immediately; back (left) edge catches up 45ms later
      rightEdge.set(targetRight);
      const t = window.setTimeout(() => leftEdge.set(targetLeft), 48);
      return () => window.clearTimeout(t);
    } else if (nextIdx < prevIdx) {
      // Front (left) edge jumps ahead immediately; back (right) edge catches up 45ms later
      leftEdge.set(targetLeft);
      const t = window.setTimeout(() => rightEdge.set(targetRight), 48);
      return () => window.clearTimeout(t);
    } else {
      leftEdge.set(targetLeft);
      rightEdge.set(targetRight);
    }
  }, [value, options, ready, leftEdge, rightEdge]);

  // Re-measure on window resize
  useEffect(() => {
    const onResize = () => {
      const el = tabRefs.current[value];
      if (!el) return;
      leftEdge.jump(el.offsetLeft);
      rightEdge.jump(el.offsetLeft + el.offsetWidth);
      setPillLeft(el.offsetLeft);
      setPillWidth(el.offsetWidth);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [value, leftEdge, rightEdge]);

  const padClass = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]';

  return (
    <div
      ref={containerRef}
      role="tablist"
      className={`relative inline-flex items-center rounded-lg p-[3px] border ${className}`}
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      {ready && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[3px] bottom-[3px] rounded-md"
          style={{
            left: pillLeft,
            width: pillWidth,
            backgroundColor: 'var(--bg-elevated)',
            boxShadow: 'var(--shadow-sm)',
            border: '1px solid var(--border-hairline)',
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(node) => {
              tabRefs.current[opt.value] = node;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 inline-flex items-center gap-1.5 rounded-md font-medium transition-colors duration-150 cursor-pointer ${padClass}`}
            style={{
              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * 3. ProgressMorphButton
 * Morphs cleanly from an action button into a compact progress bar during async tasks,
 * displays completion check, then morphs smoothly back into the button.
 */
export type MorphButtonStatus = 'idle' | 'loading' | 'success' | 'error';

interface ProgressMorphButtonProps {
  label: string;
  loadingLabel?: string;
  successLabel?: string;
  onClick: () => Promise<void> | void;
  status?: MorphButtonStatus;
  progress?: number; // optional 0..100
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: React.ReactNode;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

export const ProgressMorphButton: React.FC<ProgressMorphButtonProps> = ({
  label,
  loadingLabel = 'Working…',
  successLabel = 'Done',
  onClick,
  status: controlledStatus,
  progress,
  variant = 'primary',
  icon,
  disabled = false,
  type = 'button',
  className = '',
}) => {
  const [internalStatus, setInternalStatus] = useState<MorphButtonStatus>('idle');
  const status = controlledStatus ?? internalStatus;

  const handleClick = async () => {
    if (disabled || status === 'loading') return;
    if (controlledStatus !== undefined) {
      await onClick();
      return;
    }
    try {
      setInternalStatus('loading');
      const start = Date.now();
      await onClick();
      const elapsed = Date.now() - start;
      if (elapsed < 320) {
        await new Promise((r) => setTimeout(r, 320 - elapsed));
      }
      setInternalStatus('success');
      window.setTimeout(() => setInternalStatus('idle'), 950);
    } catch {
      setInternalStatus('error');
      window.setTimeout(() => setInternalStatus('idle'), 1200);
    }
  };

  const bgColor =
    variant === 'danger'
      ? 'var(--danger)'
      : variant === 'secondary'
        ? 'var(--bg-subtle)'
        : 'var(--accent)';

  const textColor =
    variant === 'secondary' ? 'var(--text-primary)' : '#ffffff';

  return (
    <motion.button
      type={type}
      disabled={disabled || status === 'loading'}
      onClick={type === 'submit' ? undefined : handleClick}
      layout
      animate={{
        borderRadius: status === 'loading' ? 999 : 8,
        paddingLeft: status === 'loading' ? 16 : 14,
        paddingRight: status === 'loading' ? 16 : 14,
        x: status === 'error' ? [0, -4, 4, -3, 3, 0] : 0,
      }}
      transition={{
        layout: { type: 'spring', stiffness: 450, damping: 32 },
        borderRadius: { duration: 0.2 },
        x: { duration: 0.35 },
      }}
      className={`relative inline-flex h-9 items-center justify-center overflow-hidden text-[13px] font-medium transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      style={{
        backgroundColor: status === 'success' ? 'var(--success)' : status === 'error' ? 'var(--danger)' : bgColor,
        color: status === 'success' || status === 'error' ? '#ffffff' : textColor,
        border: variant === 'secondary' ? '1px solid var(--border-hairline)' : '1px solid transparent',
        minWidth: status === 'loading' ? 148 : undefined,
      }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {status === 'loading' ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.16 }}
            className="flex w-full flex-col items-center gap-1"
          >
            <span className="text-[11px] font-medium leading-none tracking-tight opacity-95">
              {loadingLabel}
            </span>
            <span className="relative h-1.5 w-28 overflow-hidden rounded-full bg-white/25">
              {progress !== undefined ? (
                <motion.span
                  className="absolute inset-y-0 left-0 rounded-full bg-white"
                  animate={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                  transition={{ ease: 'easeOut', duration: 0.2 }}
                />
              ) : (
                <motion.span
                  className="absolute inset-y-0 w-10 rounded-full bg-white"
                  animate={{ x: [-40, 112] }}
                  transition={{ repeat: Infinity, duration: 0.95, ease: 'easeInOut' }}
                />
              )}
            </span>
          </motion.span>
        ) : status === 'success' ? (
          <motion.span
            key="success"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="inline-flex items-center gap-1.5"
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
            <span>{successLabel}</span>
          </motion.span>
        ) : status === 'error' ? (
          <motion.span
            key="error"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="inline-flex items-center gap-1.5"
          >
            <AlertCircle className="h-3.5 w-3.5" />
            <span>Failed</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.15 }}
            className="inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {icon}
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};
