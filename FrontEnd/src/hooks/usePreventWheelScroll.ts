import { useEffect, RefObject } from "react";

/**
 * Hook to prevent page scroll and browser pinch-zoom when wheeling or
 * trackpad-pinching over an element with its own map zoom controls.
 */
export function usePreventWheelScroll(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const preventDefault = (e: Event) => e.preventDefault();
    el.addEventListener("wheel", preventDefault, { passive: false });
    // Prevent Safari macOS native page-zoom gesture from hijacking trackpad pinch on the map.
    el.addEventListener("gesturestart", preventDefault, { passive: false });
    el.addEventListener("gesturechange", preventDefault, { passive: false });

    return () => {
      el.removeEventListener("wheel", preventDefault);
      el.removeEventListener("gesturestart", preventDefault);
      el.removeEventListener("gesturechange", preventDefault);
    };
  }, [ref]);
}
