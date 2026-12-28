"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";

export function useMedia(query: string): boolean {
  const subscribe = useCallback((changed: () => void) => {
    const media = matchMedia(query);
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, [query]);
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => false);
}

/** True while an element is at least this many pixels wide. */
export function useIsWide(element: RefObject<HTMLElement | null>, width: number): boolean {
  const [isWide, setIsWide] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setIsWide(entry.contentRect.width >= width));
    observer.observe(element.current!);
    return () => observer.disconnect();
  }, [element, width]);
  return isWide;
}
