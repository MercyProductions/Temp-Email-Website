import { Link, NavLink, Outlet } from 'react-router-dom';
import { BookOpen, ShieldCheck } from 'lucide-react';

const navLink = ({ isActive }) =>
  `px-3.5 py-1.5 rounded-lg text-sm font-semibold font-display uppercase tracking-wider transition-all ${
    isActive
      ? 'bg-panel-2 text-white shadow-[inset_0_1px_0_rgba(167,139,250,0.25),0_0_16px_-4px_rgba(139,92,246,0.5)] border border-edge-bright'
      : 'text-zinc-400 border border-transparent hover:text-white hover:bg-panel-2/60'
  }`;

export default function Layout() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Faint emblem watermark behind everything */}
      <img
        src="/omnimod-logo.png"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none fixed top-16 left-1/2 -translate-x-1/2 w-[720px] max-w-none opacity-[0.045] z-0"
      />

      <header className="sticky top-0 z-40 border-b border-edge/70 bg-surface/85 backdrop-blur-md shadow-[0_1px_0_rgba(139,92,246,0.15)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 group">
            <img
              src="/omnimod-logo-sm.png"
              alt="OmniMod emblem"
              className="h-11 w-auto drop-shadow-[0_0_12px_rgba(139,92,246,0.45)] group-hover:drop-shadow-[0_0_18px_rgba(167,139,250,0.65)] transition-all group-hover:scale-[1.03]"
            />
            <span className="font-display font-bold text-lg tracking-[0.08em] uppercase leading-none">
              <span className="text-chrome">Omni</span>
              <span className="text-violet-400">Mod</span>
              <span className="block text-[10px] tracking-[0.3em] text-zinc-500 font-semibold mt-0.5">Temp Email</span>
            </span>
          </Link>
          <nav className="flex items-center gap-1.5">
            <NavLink to="/" end className={navLink}>Inbox</NavLink>
            <NavLink to="/docs" className={navLink}>API Docs</NavLink>
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6">
        <Outlet />
      </main>

      <footer className="relative z-10 border-t border-edge/70 mt-8 bg-surface/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-violet-400/70" />
            Inboxes auto-delete after expiry. Anyone with an inbox's private link can read it — share carefully.
          </p>
          <p className="flex items-center gap-1.5">
            <BookOpen className="size-3.5" />
            OmniMod Temp Email · receive-only · <Link to="/docs" className="text-zinc-400 hover:text-violet-300 underline underline-offset-2">REST API</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
