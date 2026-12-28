"use client";

import { useSearchParams } from "next/navigation";

/** Overlays opened in this visit. Closing one of these is the same as pressing Back. */
const opened = new Set<string>();

function urlWith(name: string, value: string | null): string {
  const params = new URLSearchParams(window.location.search);
  if (value === null) params.delete(name);
  else params.set(name, value);
  const query = params.toString();
  return query ? `?${query}` : window.location.pathname;
}

/** Keeps an open preview or step in the address, so the browser's Back and Forward buttons close and reopen it. */
export function openOverlay(name: string, value: string) {
  if (new URLSearchParams(window.location.search).has(name)) {
    window.history.replaceState(null, "", urlWith(name, value));
  } else {
    opened.add(name);
    window.history.pushState(null, "", urlWith(name, value));
  }
}

export function closeOverlay(name: string) {
  if (!new URLSearchParams(window.location.search).has(name)) return;
  if (opened.delete(name)) window.history.back();
  else window.history.replaceState(null, "", urlWith(name, null));
}

export const useOverlay = (name: string) => useSearchParams().get(name);
