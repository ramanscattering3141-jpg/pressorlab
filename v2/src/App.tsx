import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { href, useLocation } from './router';
import { scenarioById } from './engine/scenarios';
import { SimContext, useSimulation } from './store';
import { applyTheme, loadTheme, type Theme } from './ui/theme';
import { PROVENANCE } from './content/provenance';
import { setRealism, useRealism } from './ui/realism';
import { setExtendedRange, useExtendedRange } from './ui/ceilings';
import { setDoseUnits, useDoseUnits, type DoseUnitPreference } from './ui/units';
import { Seg } from './ui/kit';
import { Acknowledgement } from './ui/Ack';
import { PrimerPage } from './pages/primer';
import { CasePage } from './pages/case';
import { PhysiologyPage } from './pages/physiology';
import { ComparePage } from './pages/compare';
import { EvidencePage } from './pages/evidence';
import { ModelPage } from './pages/model';
import { AboutPage } from './pages/about';
import { NotFoundPage } from './pages/notfound';

// Seven tabs became six. The simulator and the scenarios are one page now (pages/case.tsx), the
// physiology laboratory is both a drawer inside a case and the Sandbox tab, and "The model" is
// reached from About rather than carrying a tab of its own.
const TABS: Array<{ path: string; label: string }> = [
  { path: '/', label: 'Primer' },
  { path: '/cases', label: 'Cases' },
  { path: '/sandbox', label: 'Sandbox' },
  { path: '/compare', label: 'Compare' },
  { path: '/evidence', label: 'Evidence' },
  { path: '/about', label: 'About' },
];

export function App() {
  const sim = useSimulation();
  const loc = useLocation();
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const units = useDoseUnits();
  const extended = useExtendedRange();
  const realism = useRealism();
  const [menuOpen, setMenuOpen] = useState(false);
  const applied = useRef(new Set<string>());

  useEffect(() => applyTheme(theme), [theme]);

  // A scenario can deteriorate on a timer: apply any stage whose moment has arrived, once.
  useEffect(() => {
    if (!sim.scenarioId) {
      applied.current.clear();
      return;
    }
    const scenario = scenarioById.get(sim.scenarioId);
    if (!scenario?.stages) return;
    for (const stage of scenario.stages) {
      const key = `${sim.scenarioId}:${stage.label}`;
      if (applied.current.has(key)) continue;
      if (sim.state.t >= stage.atMinute * 60) {
        applied.current.add(key);
        sim.setPatient(stage.patch, stage.message);
      }
    }
  }, [sim.scenarioId, Math.floor(sim.state.t)]);

  useEffect(() => {
    document.title =
      sim.frame.haemo.map < 65
        ? `MAP ${sim.frame.haemo.map.toFixed(0)} · PressorLab`
        : 'PressorLab';
  }, [Math.round(sim.frame.haemo.map)]);

  // Memoised by route: the provider re-renders on every tick, and without this every page would be
  // diffed sixty times a second. Components that read the simulation subscribe through the context
  // and update on their own.
  const page = useMemo(() => {
    switch (loc.path) {
      case '/cases':
        return <CasePage query={loc.query} />;
      case '/sandbox':
      case '/physiology':
        return <PhysiologyPage />;
      case '/compare':
        return <ComparePage />;
      case '/evidence':
        return <EvidencePage query={loc.query} />;
      case '/model':
        return <ModelPage />;
      case '/about':
        return <AboutPage />;
      case '/':
      case '/primer':
        return <PrimerPage />;
      default:
        // Anything else used to fall through to the primer, so a mistyped or stale address showed a
        // page with no tab marked current and no sign that the address was wrong. The model page
        // and the physiology laboratory are reachable from links rather than tabs, which makes a
        // wrong address easy to arrive at and worth naming.
        return <NotFoundPage path={loc.path} />;
    }
  }, [loc.path, loc.query.toString()]);

  return (
    <SimContext.Provider value={sim}>
      <div class="shell">
        <Acknowledgement />
        <header class="topbar">
          <a class="brand" href={href('/')}>
            <span>
              Pressor<span class="mark">Lab</span>
            </span>
            <small>cardiovascular pharmacology simulator</small>
          </a>
          <nav class="tabs">
            {TABS.map((t) => (
              <a key={t.path} href={href(t.path)} aria-current={loc.path === t.path ? 'page' : undefined}>
                {t.label}
              </a>
            ))}
          </nav>
          <span class="spacer" />
          <div class="topbar-menu">
            <button
              type="button"
              class="btn tiny"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              Settings
            </button>
            {menuOpen && (
              <div class="menu" role="menu">
                <Seg
                  label="Colour theme"
                  options={[
                    { value: 'auto', label: 'Auto' },
                    { value: 'light', label: 'Light' },
                    { value: 'dark', label: 'Dark' },
                  ]}
                  value={theme}
                  onChange={(t) => setTheme(t as Theme)}
                />
                <Seg
                  label="Dose units"
                  options={[
                    { value: 'per-min', label: 'mcg/min' },
                    { value: 'per-kg-min', label: 'mcg/kg/min' },
                  ]}
                  value={units}
                  onChange={(u) => setDoseUnits(u as DoseUnitPreference)}
                />
                <p class="tiny muted" style="margin:0">
                  Both units are always shown; this chooses which one leads, for the two drugs that are
                  genuinely charted both ways. Noradrenaline and adrenaline follow it. Vasopressin stays
                  units/h and phenylephrine mcg/min, and dobutamine and milrinone stay mcg/kg/min, because
                  that is how each of them is given. Changing this changes nothing the patient does.
                </p>
                <label class="tiny" style="display:flex; gap:6px; align-items:flex-start">
                  <input
                    type="checkbox"
                    checked={extended}
                    onChange={(e) => setExtendedRange((e.target as HTMLInputElement).checked)}
                  />
                  <span>
                    Extended dose range — allow doses above the institutional maximum, for teaching what happens
                    past it. No institutional maxima have been entered yet, so every drug currently shows its
                    wider educational range whether this is on or off.
                  </span>
                </label>
                <label class="tiny" style="display:flex; gap:6px; align-items:flex-start">
                  <input
                    type="checkbox"
                    checked={realism.measurementNoise}
                    onChange={(e) => setRealism({ measurementNoise: (e.target as HTMLInputElement).checked })}
                  />
                  <span>
                    Measurement noise — the monitor wobbles the way instruments wobble. Seeded, so the same seed
                    gives the same readings, and applied only at the monitor: the circulation underneath is
                    unchanged.
                  </span>
                </label>
                <label class="tiny" style="display:flex; gap:6px; align-items:flex-start">
                  <input
                    type="checkbox"
                    checked={realism.patientVariation}
                    onChange={(e) => setRealism({ patientVariation: (e.target as HTMLInputElement).checked })}
                  />
                  <span>
                    Patient variation — admit a patient with the case's diagnosis rather than the case itself.
                    Takes effect the next time you admit.
                  </span>
                </label>
                {(realism.measurementNoise || realism.patientVariation) && (
                  <label class="tiny" style="display:flex; gap:6px; align-items:center">
                    Seed
                    <input
                      type="number"
                      min="1"
                      step="1"
                      style="width:80px"
                      value={realism.seed}
                      onChange={(e) => setRealism({ seed: Math.max(1, Math.round(Number((e.target as HTMLInputElement).value) || 1)) })}
                    />
                  </label>
                )}
                <button
                  type="button"
                  class="btn"
                  onClick={() => {
                    sim.reset();
                    setMenuOpen(false);
                  }}
                  title="Back to a healthy adult with no infusions"
                >
                  Reset to a healthy adult
                </button>
                <a class="btn" href={href('/model')} onClick={() => setMenuOpen(false)}>
                  What the model assumes
                </a>
              </div>
            )}
          </div>
        </header>
        {page}
        <footer class="foot">
          PressorLab is an educational simulation of cardiovascular physiology and pharmacology. It is not a
          medical device, and nothing in it is clinical advice. ·{' '}
          <a href={href('/about')}>About and limitations</a> · <a href={href('/model')}>What the model assumes</a> ·{' '}
          <span class="tiny">
            v{PROVENANCE.version} ({PROVENANCE.commit}){PROVENANCE.reviewer === null && ' · not clinically reviewed'}
          </span>
        </footer>
      </div>
    </SimContext.Provider>
  );
}
