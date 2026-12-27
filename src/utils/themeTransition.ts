type ThemeTransitionRunner = (fromBgColor: string, onSwap: () => void) => void;

let runner: ThemeTransitionRunner | null = null;

export function registerThemeTransitionRunner(fn: ThemeTransitionRunner | null) {
  runner = fn;
}

/**
 * Triggers a silky 120Hz UI-thread crossfade veil while swapping Light <-> Dark themes.
 * Falls back immediately to `onSwap()` if the root overlay is not mounted.
 */
export function triggerSmoothThemeTransition(
  fromBgColor: string,
  onSwap: () => void
) {
  if (runner) {
    runner(fromBgColor, onSwap);
  } else {
    onSwap();
  }
}
