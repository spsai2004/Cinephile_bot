import React, { useState } from 'react';
import { Activity, ArrowRight, Bell, Eye, EyeOff, Film, Lock, Mail, MapPin, Radio, ShieldCheck } from 'lucide-react';
import { Route, Routes } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { apiRequest, getAuthToken, setAuthToken } from './lib/api';
import { Layout } from './components/Layout';
import { CreateTrackerWizard } from './pages/CreateTrackerWizard';
import {
  LiveShowsPage,
  OverviewPage,
  SimpleSectionPage,
  TrackersPage,
} from './pages/DashboardPages';

function AuthScreen({ onSuccess }: { onSuccess: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ token: string }>(
        mode === 'login' ? '/api/auth/login' : '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ email, password, display_name: displayName }),
        }
      );
      setAuthToken(res.token);
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <main className="min-h-screen bg-[#070A12] text-slate-100 grid lg:grid-cols-[1.08fr_0.92fr]">
      <section className="hidden lg:flex relative overflow-hidden border-r border-white/[0.06] items-end p-12 xl:p-16">
        <div className="absolute inset-0 auth-aurora" />
        <div className="absolute inset-0 auth-overlay" />
        <div className="relative z-10 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/10 px-3 py-1.5 text-xs font-semibold text-violet-200 mb-7">
            <Activity className="w-3.5 h-3.5" />
            Live availability monitor
          </div>
          <h1 className="text-5xl xl:text-6xl font-bold leading-[1.05] tracking-tight text-white">
            Never miss the
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-violet-300 to-cyan-300">
              perfect show.
            </span>
          </h1>
          <p className="mt-5 text-base leading-7 text-slate-300 max-w-md">
            Set your preferences once. Cinephile watches Hyderabad movie listings and alerts you when seats open.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-3 max-w-md">
            {[
              ['2', 'Booking sources'],
              ['24/7', 'Monitoring'],
              ['IST', 'Local time'],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-white/[0.08] bg-white/[0.04] backdrop-blur-xl p-4">
                <div className="text-lg font-bold text-white">{value}</div>
                <div className="mt-1 text-[11px] text-slate-400">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative flex items-center justify-center p-5 sm:p-8">
        <div className="absolute inset-0 lg:hidden auth-aurora opacity-40" />
        <form onSubmit={handleSubmit} className="relative z-10 w-full max-w-[440px]">
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300">
                <Film className="w-5 h-5" />
              </div>
              <div>
                <div className="font-bold text-white">Cinephile</div>
                <div className="text-[11px] text-slate-500">HYDERABAD</div>
              </div>
            </div>
            <h2 className="text-3xl font-bold tracking-tight text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              {mode === 'login' ? 'Sign in to manage your movie trackers.' : 'Start monitoring available movie shows.'}
            </p>
          </div>

          <div className="space-y-4">
            {mode === 'register' && (
              <label className="block">
                <span className="mb-2 block text-xs font-medium text-slate-300">Display name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  className="auth-input"
                />
              </label>
            )}
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-300">Email address</span>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="auth-input pl-10"
                />
              </div>
            </label>
            <label className="block">
              <span className="mb-2 block text-xs font-medium text-slate-300">Password</span>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="auth-input pl-10 pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </label>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3.5 py-3 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" className="primary-button mt-6 w-full py-3.5">
            {mode === 'login' ? 'Sign in' : 'Create account'}
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="mt-6 text-center text-sm text-slate-500">
            {mode === 'login' ? 'New to Cinephile?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode(mode === 'login' ? 'register' : 'login');
              }}
              className="font-semibold text-violet-300 hover:text-violet-200"
            >
              {mode === 'login' ? 'Create an account' : 'Sign in'}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getAuthToken()));

  const { data: me } = useQuery({
    queryKey: ['me'],
    queryFn: () => apiRequest<any>('/api/auth/me'),
    enabled: authed,
  });

  if (!authed) {
    return <AuthScreen onSuccess={() => setAuthed(true)} />;
  }

  return (
    <Layout
      demoMode={Boolean(me?.demo_mode)}
      userEmail={me?.user?.email || ''}
      onLogout={() => {
        setAuthToken(null);
        setAuthed(false);
      }}
    >
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route
          path="/discover"
          element={<SimpleSectionPage title="Discover Movies (India)" endpoint="/api/catalog/movies" itemKey="movies" />}
        />
        <Route path="/create-tracker" element={<CreateTrackerWizard />} />
        <Route path="/trackers" element={<TrackersPage />} />
        <Route path="/live-shows" element={<LiveShowsPage />} />
        <Route
          path="/history"
          element={<SimpleSectionPage title="Availability History" endpoint="/api/history" itemKey="history" />}
        />
        <Route
          path="/social-radar"
          element={
            <div className="space-y-6">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Phase 4</div>
                <h1 className="text-3xl font-bold tracking-tight text-white">Social Radar</h1>
              </div>
              <div className="cinema-card relative overflow-hidden p-7 sm:p-9 max-w-3xl">
                <div className="absolute right-0 top-0 w-64 h-64 rounded-full bg-violet-500/5 blur-3xl" />
                <div className="relative">
                  <div className="w-12 h-12 rounded-2xl bg-violet-500/12 border border-violet-400/20 flex items-center justify-center text-violet-300">
                    <Radio className="w-5 h-5" />
                  </div>
                  <h2 className="mt-5 text-xl font-semibold text-white">X / Twitter monitoring</h2>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
                    Scheduled for a future release. It will use the official X API v2 and remain isolated from core ticket monitoring.
                  </p>
                  <span className="mt-5 inline-flex rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
                    Coming soon
                  </span>
                </div>
              </div>
            </div>
          }
        />
        <Route
          path="/notifications"
          element={<SimpleSectionPage title="Notifications" endpoint="/api/notifications" itemKey="notifications" />}
        />
        <Route
          path="/settings"
          element={
            <div className="space-y-6 max-w-4xl">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-400 mb-2">Preferences</div>
                <h1 className="text-3xl font-bold tracking-tight text-white">Settings</h1>
              </div>
              <div className="cinema-card divide-y divide-slate-800/70">
                <div className="p-5 sm:p-6 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-400/15 flex items-center justify-center text-cyan-300 shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-white">Default market</h2>
                    <p className="mt-1 text-sm text-slate-400">India • Hyderabad • Asia/Kolkata • INR</p>
                  </div>
                </div>
                <div className="p-5 sm:p-6 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-400/15 flex items-center justify-center text-violet-300 shrink-0">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-white">Telegram alerts</h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {me?.telegram?.is_verified
                        ? `Linked (@${me.telegram.telegram_username || me.telegram.telegram_chat_id})`
                        : 'Not linked yet'}
                    </p>
                  </div>
                  <span className={`ml-auto rounded-full border px-2.5 py-1 text-xs ${me?.telegram?.is_verified ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 bg-slate-800/50 text-slate-400'}`}>
                    {me?.telegram?.is_verified ? 'Connected' : 'Offline'}
                  </span>
                </div>
              </div>
            </div>
          }
        />
        <Route
          path="/admin"
          element={<SimpleSectionPage title="Admin / Source Health" endpoint="/api/health" itemKey="providers" />}
        />
      </Routes>
    </Layout>
  );
}
