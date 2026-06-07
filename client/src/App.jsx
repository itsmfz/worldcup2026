import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard.jsx';
import SquadManager from './pages/SquadManager.jsx';
import SimLab from './pages/SimLab.jsx';
import Bracket from './pages/Bracket.jsx';
import Venues from './pages/Venues.jsx';
import Fixtures from './pages/Fixtures.jsx';
import Forecast from './pages/Forecast.jsx';
import Elo from './pages/Elo.jsx';

const tabs = [
  { to: '/', label: 'Index', end: true },
  { to: '/fixtures', label: 'Fixtures' },
  { to: '/squads', label: 'Squads' },
  { to: '/lab', label: 'Sim Lab' },
  { to: '/forecast', label: 'Forecast' },
  { to: '/elo', label: 'Elo' },
  { to: '/bracket', label: 'Bracket' },
  { to: '/venues', label: 'Venues' },
];

// The Index (dashboard) is the light "landing"; data tools stay dark.
const LIGHT_ROUTES = new Set(['/']);

export default function App() {
  const { pathname } = useLocation();
  const theme = LIGHT_ROUTES.has(pathname) ? 'theme-light' : 'theme-dark';
  const [menuOpen, setMenuOpen] = useState(false);

  // close the mobile menu whenever the route changes
  useEffect(() => { setMenuOpen(false); }, [pathname]);

  return (
    <div className={`${theme} shell flex flex-col`}>
      <header className="sticky top-0 z-30" style={{ background: 'var(--bg)' }}>
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="flex items-center justify-between h-16">
            <NavLink to="/" className="flex items-baseline gap-2 group">
              <span className="display text-xl">WC</span>
              <span className="display text-xl text-accent">26</span>
              <span className="label hidden sm:block ml-1">Match Prediction Lab</span>
            </NavLink>

            {/* desktop nav */}
            <nav className="hidden md:flex flex-wrap items-center gap-x-5 gap-y-1 justify-end">
              {tabs.map(t => (
                <NavLink key={t.to} to={t.to} end={t.end}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                  {t.label}
                </NavLink>
              ))}
            </nav>

            {/* mobile hamburger */}
            <button
              className="md:hidden burger"
              aria-label="Toggle navigation"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(o => !o)}>
              <span className={`burger-bar ${menuOpen ? 'open-1' : ''}`} />
              <span className={`burger-bar ${menuOpen ? 'open-2' : ''}`} />
              <span className={`burger-bar ${menuOpen ? 'open-3' : ''}`} />
            </button>
          </div>

          {/* mobile menu panel */}
          <div className={`md:hidden mobile-menu ${menuOpen ? 'is-open' : ''}`}>
            <nav className="flex flex-col py-2">
              {tabs.map(t => (
                <NavLink key={t.to} to={t.to} end={t.end}
                  className={({ isActive }) => `nav-link nav-link-mobile ${isActive ? 'active' : ''}`}>
                  {t.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="hairline" />
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-10">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/fixtures" element={<Fixtures />} />
          <Route path="/squads" element={<SquadManager />} />
          <Route path="/lab" element={<SimLab />} />
          <Route path="/forecast" element={<Forecast />} />
          <Route path="/elo" element={<Elo />} />
          <Route path="/bracket" element={<Bracket />} />
          <Route path="/venues" element={<Venues />} />
        </Routes>
      </main>

      <footer className="max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-10 py-8">
        <div className="hairline mb-4" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="label">FIFA World Cup 2026 · USA · Canada · Mexico</span>
          <span className="label">Monte Carlo Prediction Engine</span>
        </div>
      </footer>
    </div>
  );
}
