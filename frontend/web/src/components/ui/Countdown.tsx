'use client';

import { useEffect, useState } from 'react';

export function Countdown({ targetIso, onExpire }: { targetIso: string; onExpire?: () => void }) {
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, new Date(targetIso).getTime() - Date.now()));

  useEffect(() => {
    const tick = () => {
      const next = Math.max(0, new Date(targetIso).getTime() - Date.now());
      setRemainingMs(next);
      if (next === 0 && onExpire) onExpire();
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [targetIso, onExpire]);

  const totalSec = Math.floor(remainingMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  return (
    <span className="font-mono text-xs font-semibold tabular-nums">
      {String(hrs).padStart(2, '0')}h {String(mins).padStart(2, '0')}m {String(secs).padStart(2, '0')}s
    </span>
  );
}
