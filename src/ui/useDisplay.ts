import { useEffect, useState } from 'preact/hooks';
import { getDisplay, subscribeDisplay, type DisplaySettings } from './display';

/** Subscribes a component to the display settings. */
export function useDisplay(): DisplaySettings {
  const [d, setD] = useState<DisplaySettings>(getDisplay);
  useEffect(() => subscribeDisplay(setD), []);
  return d;
}
