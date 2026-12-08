import { useEffect, useState } from 'react';
import { formatAngkaID } from '../../lib/formatters';

export function AnimatedNumber({
  value,
  formatter,
  className = '',
}: {
  value: number | null;
  formatter?: (n: number) => string;
  className?: string;
}) {
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === null || Number.isNaN(value)) return;
    const startVal = display;
    const target = value;
    if (startVal === target) return;

    const duration = 420;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (target - startVal) * eased);
      setDisplay(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  if (value === null) {
    return <span className={`tabular-nums ${className}`}>—</span>;
  }

  return (
    <span className={`tabular-nums ${className}`}>
      {formatter ? formatter(display) : formatAngkaID.format(display)}
    </span>
  );
}
