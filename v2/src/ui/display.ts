// Display settings: what the monitor shows, and how much of it.
//
// Two of these come from published guidance rather than taste.
//
//  - The arterial trace can be turned off. A continuously moving trace is extraneous load during
//    tasks that are about numbers and mechanisms rather than waveform morphology, and cognitive
//    load theory's coherence principle says to remove material that is not needed for the task in
//    hand (van Merriënboer & Sweller 2010; Young et al. 2014). It defaults to off for anyone whose
//    system asks for reduced motion.
//  - Density has a 'focused' and a 'full' setting because the same display cannot suit a student
//    meeting SVR for the first time and a resident reading PAOP and SvO2 together. This is the
//    expertise reversal effect: support that helps a novice becomes redundant for a more
//    experienced learner (Young et al. 2014).

export interface DisplaySettings {
  /** Show the rolling arterial pressure trace. */
  trace: boolean;
  /** 'focused' shows eight core numbers; 'full' adds PAOP, PVR and SvO2. */
  density: 'focused' | 'full';
}

const KEY = 'pressor-display';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

function initial(): DisplaySettings {
  const fallback: DisplaySettings = { trace: !prefersReducedMotion(), density: 'focused' };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
    return {
      trace: typeof parsed.trace === 'boolean' ? parsed.trace : fallback.trace,
      density: parsed.density === 'full' ? 'full' : 'focused',
    };
  } catch {
    return fallback;
  }
}

let current: DisplaySettings = initial();
const listeners = new Set<(d: DisplaySettings) => void>();

export function getDisplay(): DisplaySettings {
  return current;
}

export function setDisplay(patch: Partial<DisplaySettings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private browsing, or storage turned off. The setting still applies for this session.
  }
  for (const l of listeners) l(current);
}

export function subscribeDisplay(fn: (d: DisplaySettings) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
