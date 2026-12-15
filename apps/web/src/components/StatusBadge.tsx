import React from 'react';

const STATUS_STYLES: Record<string, string> = {
  AVAILABLE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  ACTIVE: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  HEALTHY: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  SENT: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  LIMITED_AVAILABILITY: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  BOOKING_NOT_OPEN: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  UPCOMING: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  PAUSED: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  DEGRADED: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  SOLD_OUT: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  CANCELLED: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  ERROR: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  FAILED: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  SOURCE_UNAVAILABLE: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
  UNAVAILABLE: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
  DISABLED: 'bg-slate-700/30 text-slate-400 border-slate-700',
  UNKNOWN: 'bg-slate-700/30 text-slate-400 border-slate-700',
};

export function StatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] || STATUS_STYLES.UNKNOWN;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border tracking-wide ${cls}`}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
