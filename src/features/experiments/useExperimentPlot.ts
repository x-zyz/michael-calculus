import { useSyncExternalStore } from "react";

const narrowScreen = "(max-width: 800px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(narrowScreen);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function isNarrowScreen() {
  return window.matchMedia?.(narrowScreen).matches ?? false;
}

export function useExperimentPlot([xmin, xmax, ymin, ymax]: readonly number[]) {
  const narrow = useSyncExternalStore(subscribe, isNarrowScreen);
  const width = narrow ? 380 : 520;
  const axisLeft = 45;
  const axisRight = width - 35;
  return {
    viewBox: `0 0 ${width} 260`,
    axisLeft,
    axisRight,
    px: (x: number) => axisLeft + ((x - xmin) / (xmax - xmin)) * (width - 90),
    py: (y: number) => 225 - ((y - ymin) / (ymax - ymin)) * 200,
  };
}
