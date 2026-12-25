// Shown when the address in the bar is not one of the laboratory's pages. Everything unknown used
// to render the primer, which left a mistyped or stale link looking like a page that had simply
// lost its heading.

import { href } from '../router';
import { Card } from '../ui/kit';

const PLACES: Array<{ path: string; label: string; what: string }> = [
  { path: '/', label: 'Primer', what: 'The receptors, the equations and the shock patterns.' },
  { path: '/cases', label: 'Cases', what: 'Five patients to treat, each with its own debrief.' },
  { path: '/sandbox', label: 'Physiology laboratory', what: 'Every parameter on a slider, with nothing running.' },
  { path: '/compare', label: 'Compare', what: 'Several drugs on the same patient, side by side.' },
  { path: '/evidence', label: 'Evidence', what: 'The trials, with their populations and their limits.' },
  { path: '/model', label: 'The model', what: 'Every constant, where it came from, and what is left out.' },
  { path: '/about', label: 'About', what: 'What this is, and what it is not.' },
];

export function NotFoundPage(props: { path: string }) {
  return (
    <main class="page reading">
      <div class="eyebrow">Not a page here</div>
      <h1>There is nothing at that address</h1>
      <p class="lead">
        The laboratory has no page at <code>#{props.path}</code>. It may be a link from an older version, or a
        typed address with a word out of place. Everything the simulator holds is listed below.
      </p>
      <Card title="Where to go instead" class="stack">
        <div class="case-list">
          {PLACES.map((p) => (
            <a key={p.path} class="case-card" href={href(p.path)}>
              <strong>{p.label}</strong>
              <span class="small">{p.what}</span>
            </a>
          ))}
        </div>
      </Card>
    </main>
  );
}
