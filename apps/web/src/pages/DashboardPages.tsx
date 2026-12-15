import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pause, Play, RefreshCw, Trash2, Copy, Plus, Search, CheckCircle2, MapPin, CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest, ProviderHealth, ShowRecord, Tracker } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';

export function OverviewPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiRequest<any>('/api/dashboard/summary'),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-16 rounded-2xl" />
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="skeleton h-64 rounded-2xl" />
          <div className="skeleton h-64 rounded-2xl" />
        </div>
      </div>
    );
  }
  const s = data?.summary || {};

  const cards = [
    { label: 'Active Trackers', value: s.active_trackers ?? 0, accent: 'text-violet-300', dot: 'bg-violet-400' },
    { label: 'Available Shows', value: s.available_shows ?? 0, accent: 'text-emerald-300', dot: 'bg-emerald-400' },
    { label: 'Upcoming', value: s.upcoming_bookings ?? 0, accent: 'text-amber-300', dot: 'bg-amber-400' },
    { label: 'Shows Detected', value: s.new_shows_detected ?? 0, accent: 'text-cyan-300', dot: 'bg-cyan-400' },
    { label: 'Alerts Sent', value: s.alerts_sent ?? 0, accent: 'text-violet-300', dot: 'bg-fuchsia-400' },
    {
      label: 'Healthy Sources',
      value: `${s.healthy_providers ?? 0}/${s.total_providers ?? 0}`,
      accent: 'text-emerald-300',
      dot: 'bg-emerald-400',
    },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Cinephile Monitor</div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Monitoring Overview</h1>
          <p className="text-sm text-slate-400 mt-2">
            Live ticket availability across Hyderabad
          </p>
        </div>
        <Link to="/create-tracker" className="primary-button self-start sm:self-auto">
          <Plus className="w-4 h-4" />
          Create tracker
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 md:gap-4">
        {cards.map((c) => (
          <div key={c.label} className="cinema-card cinema-card-hover p-4 md:p-5">
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
              {c.label}
            </div>
            <div className={`text-3xl font-bold mt-3 ${c.accent}`}>{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="cinema-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Latest Availability Changes</h2>
            <Link to="/history" className="text-xs text-violet-400 hover:text-violet-300">View history</Link>
          </div>
          {(data?.recent_changes || []).length === 0 ? (
            <div className="surface-inset flex items-center gap-3 p-4">
              <CheckCircle2 className="w-5 h-5 text-slate-600" />
              <p className="text-xs text-slate-400">No availability transitions recorded yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {data.recent_changes.map((c: any) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-[#090E1A] border border-slate-800/70 text-xs hover:border-slate-700 transition-colors"
                >
                  <div>
                    <div className="font-medium text-white">{c.movie_name}</div>
                    <div className="text-slate-400">
                      {c.theatre_name} • {c.show_date} {c.show_time} IST
                    </div>
                  </div>
                  <StatusBadge status={c.new_status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="cinema-card p-5 md:p-6 space-y-4">
          <h2 className="text-sm font-semibold text-white">Provider Health</h2>
          <div className="space-y-2">
            {(data?.providers || []).map((p: ProviderHealth) => (
              <div
                key={p.provider_slug}
                className="flex items-center justify-between p-3 rounded-lg bg-[#070B14] border border-slate-800/80 text-xs"
              >
                <div>
                  <div className="font-medium text-white">{p.display_name}</div>
                  <div className="text-slate-400">
                    {p.auth_configured ? 'Credentials configured' : 'Manual official URL fallback'}
                  </div>
                </div>
                <StatusBadge status={p.health_status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TrackersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const { data } = useQuery({
    queryKey: ['trackers'],
    queryFn: () => apiRequest<{ trackers: Tracker[] }>('/api/trackers'),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest(`/api/trackers/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trackers'] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/trackers/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trackers'] }),
  });

  const dupMut = useMutation({
    mutationFn: (id: string) => apiRequest(`/api/trackers/${id}/duplicate`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trackers'] }),
  });

  const checkNowMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/api/trackers/${id}/check-now`, { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trackers'] });
      qc.invalidateQueries({ queryKey: ['shows'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const trackers = (data?.trackers || []).filter((t) =>
    t.movie_title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Saved preferences</div>
          <h1 className="text-2xl font-bold text-white">My Trackers</h1>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search movie..."
            className="w-full rounded-xl bg-[#0F1624] border border-slate-700/90 pl-9 pr-3.5 py-2.5 text-sm text-white placeholder:text-slate-600"
          />
        </div>
      </div>

      <div className="grid gap-4">
        {trackers.length === 0 && (
          <div className="cinema-card px-6 py-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-violet-500/10 border border-violet-400/20 flex items-center justify-center text-violet-300">
              <Plus className="w-5 h-5" />
            </div>
            <h2 className="mt-4 font-semibold text-white">No trackers found</h2>
            <p className="mt-1 text-sm text-slate-500">Create a tracker to start monitoring movie shows.</p>
            <Link to="/create-tracker" className="primary-button mt-5">Create tracker</Link>
          </div>
        )}
        {trackers.map((t) => (
          <div key={t.id} className="cinema-card cinema-card-hover p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-white">{t.movie_title}</h3>
                <StatusBadge status={t.status} />
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" />{t.city_name}</span>
                <span>{t.all_theatres ? 'All Theatres' : t.theatres.join(', ')}</span>
                <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{t.start_date} to {t.end_date}</span>
              </div>
              <div className="text-xs text-slate-400">
                {t.preferred_language || 'Any'} • {t.preferred_format || 'Any'} • {t.ticket_quantity} tickets • Platforms: {t.platforms.join(', ')}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => checkNowMut.mutate(t.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-600/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-600/30"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Check Now
              </button>
              <button
                onClick={() =>
                  updateMut.mutate({ id: t.id, status: t.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                {t.status === 'ACTIVE' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {t.status === 'ACTIVE' ? 'Pause' : 'Resume'}
              </button>
              <button
                onClick={() => dupMut.mutate(t.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-slate-800 text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => deleteMut.mutate(t.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs bg-rose-500/15 text-rose-400 border border-rose-500/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function LiveShowsPage() {
  const { data } = useQuery({
    queryKey: ['shows'],
    queryFn: () => apiRequest<{ shows: ShowRecord[] }>('/api/shows'),
  });

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Current listings</div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Live Shows</h1>
      </div>
      <div className="cinema-card app-scrollbar overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-800/80 text-slate-500 uppercase tracking-wide">
            <tr>
              <th className="px-5 py-4">Movie</th>
              <th className="px-5 py-4">Theatre & Screen</th>
              <th className="px-5 py-4">Date & Time (IST)</th>
              <th className="px-5 py-4">Format</th>
              <th className="px-5 py-4">Platform</th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {(data?.shows || []).length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-16 text-center">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-800/60 flex items-center justify-center text-slate-500">
                    <CalendarDays className="w-5 h-5" />
                  </div>
                  <p className="mt-3 text-sm text-slate-400">No live shows are available yet.</p>
                </td>
              </tr>
            )}
            {(data?.shows || []).map((s) => (
              <tr key={s.id} className="hover:bg-violet-500/[0.035] transition-colors">
                <td className="px-5 py-4 font-semibold text-white">
                  {s.movie_name} {s.is_demo && <span className="text-[10px] text-amber-400 ml-1">[DEMO]</span>}
                </td>
                <td className="px-5 py-4 text-slate-300">
                  {s.theatre_name} {s.screen_name ? `• ${s.screen_name}` : ''}
                </td>
                <td className="px-5 py-4 text-slate-300">{s.show_date} • {s.show_time}</td>
                <td className="px-5 py-4 text-slate-300">{s.language} / {s.format}</td>
                <td className="px-5 py-4 uppercase text-cyan-400">{s.platform_slug}</td>
                <td className="px-5 py-4"><StatusBadge status={s.booking_status} /></td>
                <td className="px-5 py-4">
                  {s.official_booking_url ? (
                    <a
                      href={s.official_booking_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-violet-400 hover:text-violet-300"
                    >
                      Official Page <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SimpleSectionPage({ title, endpoint, itemKey }: { title: string; endpoint: string; itemKey: string }) {
  const { data } = useQuery({
    queryKey: [endpoint],
    queryFn: () => apiRequest<any>(endpoint),
  });
  const items = data?.[itemKey] || [];
  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Cinephile</div>
        <h1 className="text-3xl font-bold tracking-tight text-white">{title}</h1>
      </div>
      <div className="cinema-card p-4 sm:p-5 space-y-2.5">
        {items.length === 0 ? (
          <div className="py-14 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-800/60 flex items-center justify-center text-slate-500">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="mt-3 text-sm text-slate-400">No records yet.</p>
          </div>
        ) : (
          items.map((item: any) => (
            <div key={item.id || item.provider_slug} className="p-3 rounded-lg bg-[#070B14] border border-slate-800 text-xs text-slate-200 flex justify-between gap-3">
              <div>
                <div className="font-medium text-white">
                  {item.title || item.movie_name || item.display_name || item.name}
                </div>
                <div className="text-slate-400 mt-0.5">
                  {item.body || item.change_type || item.last_error_message || item.release_date || ''}
                </div>
              </div>
              {(item.new_status || item.delivery_status || item.health_status) && (
                <StatusBadge status={item.new_status || item.delivery_status || item.health_status} />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
