// The disclaimer, acknowledged once rather than shown on every page for ever.
//
// Version 1 put a permanent amber banner above the fold on every load. A banner that is always
// there is a banner nobody reads, and it took the first screen away from the patient. This asks
// once, records the answer, and then gets out of the way. The footer line stays on every page, and
// the About page carries the full statement.

import { useState } from 'preact/hooks';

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
  if (done) return null;
  return (
    <div class="ack-backdrop" role="dialog" aria-modal="true" aria-labelledby="ack-title">
      <div class="ack">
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
          type="button"
          class="btn primary big"
          onClick={() => {
            try {
              window.localStorage.setItem(KEY, 'yes');
            } catch {
              // Storage off: it will ask again next time, which is the safe direction.
            }
            setDone(true);
          }}
        >
          I understand
        </button>
      </div>
    </div>
  );
}
