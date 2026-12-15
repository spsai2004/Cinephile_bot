import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  Bell,
  Compass,
  Film,
  History,
  LayoutDashboard,
  ListChecks,
  LogOut,
  PlusCircle,
  Radio,
  Settings,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/discover', label: 'Discover Movies', icon: Compass },
  { to: '/create-tracker', label: 'Create Tracker', icon: PlusCircle },
  { to: '/trackers', label: 'My Trackers', icon: ListChecks },
  { to: '/live-shows', label: 'Live Shows', icon: Film },
  { to: '/history', label: 'Availability History', icon: History },
  { to: '/social-radar', label: 'Social Radar', icon: Radio },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/admin', label: 'Admin / Source Health', icon: ShieldCheck },
];

export function Layout({
  demoMode,
  userEmail,
  onLogout,
  children,
}: {
  demoMode: boolean;
  userEmail: string;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-transparent text-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:fixed md:inset-y-0 md:left-0 md:flex-col bg-[#0A0F1D]/95 border-r border-slate-800/80 p-4 justify-between backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-3 px-2 py-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500/25 to-cyan-400/10 border border-violet-400/30 flex items-center justify-center text-violet-300 shadow-lg shadow-violet-950/20">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold tracking-tight text-white">Cinephile</div>
              <div className="text-[11px] text-cyan-400 font-medium mt-0.5">HYDERABAD • IST</div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-violet-500/12 text-violet-200 border border-violet-500/20 shadow-lg shadow-violet-950/10'
                      : 'text-slate-400 border border-transparent hover:text-slate-100 hover:bg-slate-800/50'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute left-0 w-1 h-5 rounded-r-full bg-violet-400" />}
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="pt-4 border-t border-slate-800/80">
          <div className="flex items-center gap-2.5 px-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-white text-xs font-bold flex items-center justify-center">
              {(userEmail || 'C').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-200">Cinephile account</div>
              <div className="text-[11px] text-slate-500 truncate max-w-[150px]">{userEmail}</div>
            </div>
          </div>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0 md:ml-64">
        {demoMode && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 md:px-8 py-2 flex items-center justify-between text-xs text-amber-300">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                DEMO MODE ACTIVE — MockProvider is enabled for development/testing. Production
                defaults to <code className="text-amber-200">ENABLE_MOCK_PROVIDER=false</code>.
              </span>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 md:p-8 lg:p-10 max-w-[1500px] w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-[#0B1120] border-t border-slate-800 flex justify-around py-2 z-50">
        {NAV_ITEMS.slice(0, 5).map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 text-[10px] px-2 py-1 ${
                isActive ? 'text-violet-400' : 'text-slate-400'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            <span className="truncate max-w-[60px]">{label.split(' ')[0]}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
