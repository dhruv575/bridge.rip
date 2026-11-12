import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function subscribeReducedMotion(onChange: (reduced: boolean) => void) {
  let active = true;
  let changed = false;
  const subscription = AccessibilityInfo.addEventListener(
    "reduceMotionChanged",
    (value) => {
      changed = true;
      onChange(value);
    },
  );
  void AccessibilityInfo.isReduceMotionEnabled()
    .then((value) => {
      // A later preference event takes precedence over the initial async read.
      if (active && !changed) onChange(value);
    })
    .catch(() => { if (active && !changed) onChange(true); });
  return () => {
    active = false;
    subscription.remove();
  };
}

export function useReducedMotion(initial = true) {
  const [reduced, setReduced] = useState(initial);
  useEffect(() => subscribeReducedMotion(setReduced), []);
  return reduced;
}

/** Read the latest preference inside an animation without restarting it on render. */
export function useReducedMotionRef(initial = true, enabled = true) {
  const reduced = useRef(initial);
  useEffect(() => {
    if (!enabled) return;
    return subscribeReducedMotion((value) => {
      reduced.current = value;
    });
  }, [enabled]);
  return reduced;
}
