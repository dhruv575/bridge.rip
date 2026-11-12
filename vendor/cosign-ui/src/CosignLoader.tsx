"use client";

import { useEffect, useState } from "react";
import styles from "./CosignLoader.module.css";

// The original brand mark, grouped into its center and two rings as on native.
import { cosignMarkLayers as layers, cosignMarkArrivalRanks as arrivalRanks } from "./cosignMarkGeometry";

/** Decorative by default: the surrounding status or button supplies its label. */
export function CosignLoader({ size = 32, settled = false, gatherProgress }: { size?: number; settled?: boolean; gatherProgress?: number }) {
  const joined = gatherProgress === undefined ? undefined : Math.floor(Math.max(0, Math.min(1, gatherProgress)) * 18);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const update = () => setPaused(document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return (
    <svg width={size} height={size} viewBox="0 0 249 249" fill="currentColor"
      aria-hidden="true" focusable="false" className={styles.loader} data-paused={paused || undefined} data-settled={settled || undefined} data-gathering={joined !== undefined || undefined}>
      {layers.map((paths, index) => (
        <g key={index} className={styles.ring}>
          {paths.map((d, pathIndex) => <path key={pathIndex} d={d} data-joined={joined === undefined ? undefined : arrivalRanks[index][pathIndex] <= joined} />)}
        </g>
      ))}
    </svg>
  );
}
