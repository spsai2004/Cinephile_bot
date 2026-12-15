import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../lib/api';
import { ArrowLeft, ArrowRight, Check, Clapperboard, MapPin, SlidersHorizontal, Bell, Building2 } from 'lucide-react';

const trackerSchema = z
  .object({
    movie_title: z.string().min(1, 'Movie title is required'),
    movie_release_date: z.string().optional(),
    country: z.string().default('India'),
    city_name: z.string().min(1, 'City is required'),
    all_theatres: z.boolean().default(true),
    theatres: z.array(z.string()).default([]),
    screen_preference: z.string().optional(),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid start date required'),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid end date required'),
    time_preference_type: z.enum(['any', 'specific', 'range', 'slot']).default('any'),
    specific_time: z.string().optional(),
    time_slots: z.array(z.string()).default([]),
    preferred_language: z.string().default('Telugu'),
    preferred_format: z.string().default('IMAX'),
    ticket_quantity: z.coerce.number().int().min(1).max(20),
    platforms: z.array(z.string()).min(1, 'Select at least one platform'),
    notify_telegram: z.boolean().default(true),
    notify_dashboard: z.boolean().default(true),
    alert_on_available: z.boolean().default(true),
    alert_on_limited: z.boolean().default(true),
    alert_on_sold_out: z.boolean().default(false),
  })
  .refine((d) => d.start_date <= d.end_date, {
    message: 'Start date cannot be after end date',
    path: ['end_date'],
  });

type TrackerFormValues = z.infer<typeof trackerSchema>;

const STEPS = [
  { label: 'Movie', icon: Clapperboard },
  { label: 'Location', icon: MapPin },
  { label: 'Preferences', icon: SlidersHorizontal },
  { label: 'Platforms', icon: Building2 },
  { label: 'Alerts', icon: Bell },
  { label: 'Review', icon: Check },
];

export function CreateTrackerWizard() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data: moviesData } = useQuery({
    queryKey: ['movies'],
    queryFn: () => apiRequest<{ movies: any[] }>('/api/catalog/movies'),
  });
  const { data: theatresData } = useQuery({
    queryKey: ['theatres', 'Hyderabad'],
    queryFn: () => apiRequest<{ theatres: any[] }>('/api/catalog/theatres?city=Hyderabad'),
  });

  const today = new Date().toISOString().slice(0, 10);

  const form = useForm<TrackerFormValues>({
    resolver: zodResolver(trackerSchema),
    defaultValues: {
      movie_title: '',
      country: 'India',
      city_name: 'Hyderabad',
      all_theatres: true,
      theatres: [],
      screen_preference: '',
      start_date: today,
      end_date: today,
      time_preference_type: 'any',
      time_slots: [],
      preferred_language: 'Telugu',
      preferred_format: 'IMAX',
      ticket_quantity: 2,
      platforms: ['bookmyshow', 'district'],
      notify_telegram: true,
      notify_dashboard: true,
      alert_on_available: true,
      alert_on_limited: true,
      alert_on_sold_out: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: TrackerFormValues) =>
      apiRequest('/api/trackers', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['trackers'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      navigate('/trackers');
    },
  });

  const values = form.watch();

  const toggleArrayValue = (field: 'theatres' | 'platforms' | 'time_slots', item: string) => {
    const current = form.getValues(field);
    const next = current.includes(item)
      ? current.filter((x) => x !== item)
      : [...current, item];
    form.setValue(field, next, { shouldValidate: true });
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-2">
        <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400">New monitor</div>
        <h1 className="text-3xl font-bold tracking-tight text-white">Create Movie Tracker</h1>
        <p className="text-sm text-slate-400">Choose exactly what Cinephile should watch.</p>
      </div>

      <div className="cinema-card p-3 sm:p-4">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {STEPS.map(({ label, icon: Icon }, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`group flex items-center justify-center gap-2 min-h-12 px-2 py-2.5 rounded-xl text-xs font-medium border transition-all ${
                idx === step
                  ? 'bg-violet-500/15 border-violet-400/35 text-violet-200 shadow-lg shadow-violet-950/10'
                  : idx < step
                    ? 'bg-emerald-500/8 border-emerald-500/20 text-emerald-300'
                    : 'bg-[#090E1A] border-slate-800/80 text-slate-500 hover:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit((data) => createMutation.mutate(data))}
        className="cinema-card p-5 sm:p-7 space-y-6"
      >
        {step === 0 && (
          <div className="space-y-4">
            <label className="block text-sm font-medium text-slate-200">
              Movie Title *
              <input
                {...form.register('movie_title')}
                placeholder="e.g., Kalki 2898 AD: Part 2"
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
              />
            </label>
            {form.formState.errors.movie_title && (
              <p className="text-xs text-rose-400">{form.formState.errors.movie_title.message}</p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {(moviesData?.movies || []).map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => {
                    form.setValue('movie_title', m.title);
                    if (m.release_date) form.setValue('movie_release_date', m.release_date);
                  }}
                  className="text-left p-3 rounded-lg bg-[#070B14] border border-slate-800 hover:border-violet-500/60 transition-colors"
                >
                  <div className="text-xs font-semibold text-white truncate">{m.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {m.release_date || 'TBA'} • {m.certification || 'UA'}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm font-medium text-slate-200">
                Country
                <input
                  {...form.register('country')}
                  className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                />
              </label>
              <label className="block text-sm font-medium text-slate-200">
                City *
                <select
                  {...form.register('city_name')}
                  className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                >
                  <option value="Hyderabad">Hyderabad</option>
                  <option value="Bengaluru">Bengaluru</option>
                  <option value="Mumbai">Mumbai</option>
                  <option value="Chennai">Chennai</option>
                  <option value="Delhi NCR">Delhi NCR</option>
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-200">
              <input type="checkbox" {...form.register('all_theatres')} />
              Monitor all theatres in {values.city_name}
            </label>
            {!values.all_theatres && (
              <div className="grid sm:grid-cols-2 gap-2">
                {(theatresData?.theatres || []).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleArrayValue('theatres', t.name)}
                    className={`p-3 rounded-lg border text-left text-xs ${
                      values.theatres.includes(t.name)
                        ? 'bg-violet-600/20 border-violet-500 text-violet-200'
                        : 'bg-[#070B14] border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="font-semibold">{t.name}</div>
                    <div className="text-slate-400">{t.area}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block text-sm text-slate-200">
              Start Date *
              <input
                type="date"
                {...form.register('start_date')}
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-sm text-slate-200">
              End Date *
              <input
                type="date"
                {...form.register('end_date')}
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-sm text-slate-200">
              Screen Preference (optional)
              <input
                {...form.register('screen_preference')}
                placeholder="e.g., PCX Screen or leave blank for any"
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-sm text-slate-200">
              Ticket Quantity *
              <input
                type="number"
                min={1}
                max={20}
                {...form.register('ticket_quantity')}
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block text-sm text-slate-200">
              Language
              <select
                {...form.register('preferred_language')}
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="Telugu">Telugu</option>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
                <option value="Tamil">Tamil</option>
                <option value="Malayalam">Malayalam</option>
                <option value="any">Any Language</option>
              </select>
            </label>
            <label className="block text-sm text-slate-200">
              Format
              <select
                {...form.register('preferred_format')}
                className="mt-1.5 w-full rounded-lg bg-[#070B14] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="IMAX">IMAX</option>
                <option value="2D">2D</option>
                <option value="3D">3D</option>
                <option value="4DX">4DX</option>
                <option value="Dolby Cinema">Dolby Cinema</option>
                <option value="ScreenX">ScreenX</option>
                <option value="any">Any Format</option>
              </select>
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">Select booking platforms to monitor:</p>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { slug: 'bookmyshow', label: 'BookMyShow', note: 'Authorized / Manual Fallback' },
                { slug: 'district', label: 'District by Zomato', note: 'Authorized MCP / Manual' },
                { slug: 'mock', label: 'MockProvider (DEV)', note: 'Deterministic Test Scenario' },
              ].map((p) => (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => toggleArrayValue('platforms', p.slug)}
                  className={`p-4 rounded-xl border text-left transition-colors ${
                    values.platforms.includes(p.slug)
                      ? 'bg-violet-600/20 border-violet-500 text-white'
                      : 'bg-[#070B14] border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-semibold text-sm">{p.label}</div>
                  <div className="text-xs text-slate-400 mt-1">{p.note}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-sm text-slate-200">
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('notify_telegram')} />
              Send Telegram Bot alerts (requires linked Telegram chat)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('notify_dashboard')} />
              Record Dashboard alerts
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('alert_on_available')} />
              Notify when tickets become AVAILABLE
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('alert_on_limited')} />
              Notify on LIMITED AVAILABILITY
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('alert_on_sold_out')} />
              Notify when SOLD OUT
            </label>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-2 text-sm text-slate-300 bg-[#070B14] p-4 rounded-lg border border-slate-800">
            <div><strong className="text-white">Movie:</strong> {values.movie_title || '—'}</div>
            <div><strong className="text-white">Location:</strong> {values.city_name}, {values.country} ({values.all_theatres ? 'All Theatres' : values.theatres.join(', ')})</div>
            <div><strong className="text-white">Dates:</strong> {values.start_date} to {values.end_date}</div>
            <div><strong className="text-white">Preferences:</strong> {values.preferred_language} • {values.preferred_format} • {values.ticket_quantity} tickets</div>
            <div><strong className="text-white">Platforms:</strong> {values.platforms.join(', ')}</div>
            <p className="text-xs text-cyan-400 pt-2">
              Manual payment boundary: Cinephile Bot will alert you and open official booking links, never auto-checkout.
            </p>
          </div>
        )}

        {createMutation.isError && (
          <div className="text-xs text-rose-400">{(createMutation.error as Error).message}</div>
        )}

        <div className="flex justify-between pt-4 border-t border-slate-800">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="secondary-button disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="primary-button"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-5 py-2 rounded-lg text-sm font-medium bg-cyan-600 hover:bg-cyan-500 text-white"
            >
              {createMutation.isPending ? 'Creating...' : 'Create Tracker'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
