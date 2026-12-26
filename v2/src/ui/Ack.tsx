// The disclaimer, acknowledged once rather than shown on every page for ever.
//
// Version 1 put a permanent amber banner above the fold on every load. A banner that is always
// there is a banner nobody reads, and it took the first screen away from the patient. This asks
// once, records the answer, and then gets out of the way. The footer line stays on every page, and
// the About page carries the full statement.

import { useEffect, useRef, useState } from 'preact/hooks';

const KEY = 'pressorlab-v2-acknowledged';

function alreadyAcknowledged(): boolean {
  try {
    return window.localStorage.getItem(KEY) === 'yes';
  } catch {
    return false;
  }
}

export function Acknowledgement() {
  const [done, setDone] = useState(alreadyAcknowledged);
  const panel = useRef<HTMLDivElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);

  /*
   * This says aria-modal, which tells a screen reader that everything behind it is inert. It was
   * not behaving that way. Focus started on the body rather than in the dialog, and thirteen of
   * fourteen presses of Tab landed on the page behind — so a keyboard user tabbed through content
   * their screen reader had just been told did not exist, and could pass the one button here
   * without ever reaching it. This is the first thing anyone meets and it gates the whole
   * application, so it is the worst possible place for that.
   *
   * Escape deliberately does nothing. The dialog is asking the reader to acknowledge that the
   * patient is a set of equations; a gate you can dismiss without answering is not a gate.
   */
  useEffect(() => {
    if (done) return undefined;
    confirm.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const inside = panel.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!inside || inside.length === 0) return;
      const first = inside[0];
      const last = inside[inside.length - 1];
      const here = document.activeElement;
      if (!panel.current?.contains(here)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && here === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && here === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [done]);

  if (done) return null;
  return (
    <div class="ack-backdrop" role="dialog" aria-modal="true" aria-labelledby="ack-title">
      <div class="ack" ref={panel}>
        <h2 id="ack-title">This is a simulator, not a patient</h2>
        <p>
          PressorLab V2 is an educational model of cardiovascular physiology and pharmacology. The patient is a set
          of equations. The numbers it produces are illustrative of physiological relationships; they are not
          validated clinical predictions and must not be used to guide the treatment of anyone.
        </p>
        <p>
          It is not a medical device and not clinical decision support. Where a constant is an assumption rather than
          a measurement, the model says so and names what it was calibrated against.
        </p>
        <button
          ref={confirm}
          type="button"
          class="btn primary big"
          onClick={() => {
            try {
              window.localStorage.setItem(KEY, 'yes');
            } catch {
              // Storage off: it will ask again next time, which is the safe direction.
            }
            setDone(true);
            // Hand the reader back to the top of the page rather than dropping them on the body,
            // where the next Tab would start from wherever the browser decides.
            requestAnimationFrame(() => {
              const main = document.querySelector('a.skip, main, h1');
              if (main instanceof HTMLElement) {
                if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
                main.focus();
              }
            });
          }}
        >
          I understand
        </button>
      </div>
    </div>
  );
}
