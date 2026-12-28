"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Home, PlanReading } from "@alcove/core";
import { usePlanTrace } from "@alcove/core/plan-trace";
import { redo, trackUndo, undo } from "@alcove/core/undo";
import type { PlanImage } from "@/lib/readPlan";
import { keepHomeSaved } from "@/lib/savedHome";
import { Icon } from "./Icon";

/** A floor plan being worked on. It lives here so going back to it from the room loses nothing. */
export interface PlanDraft { image: PlanImage; found: { reading: PlanReading; home: Home } | null; checked: string; width: string }

interface Shell {
  draft: PlanDraft | null;
  setDraft: (change: (draft: PlanDraft | null) => PlanDraft | null) => void;
  trace: ReturnType<typeof usePlanTrace>;
  /** Shows a short message, with Undo beside it when the change can be taken back. */
  notify: (text: string, canUndo?: boolean) => void;
  /** False until the shopper's saved home has been loaded. */
  ready: boolean;
}

const ShellContext = createContext<Shell | null>(null);
export const useShell = () => useContext(ShellContext)!;

const TOAST_MS = 7000;
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && target.matches("input:not([type=radio]), textarea, select");

export function AppShell({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<PlanDraft | null>(null);
  const [toast, setToast] = useState<{ text: string; canUndo: boolean; id: number } | null>(null);
  const [ready, setReady] = useState(false);
  const trace = usePlanTrace();
  const nextId = useRef(0);

  useEffect(() => {
    const stopSaving = keepHomeSaved();
    const stopTracking = trackUndo();
    setReady(true);
    return () => {
      stopTracking();
      stopSaving();
    };
  }, []);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const url = draft?.image.url;
  useEffect(() => {
    if (url) return () => URL.revokeObjectURL(url);
  }, [url]);

  const notify = useCallback((text: string, canUndo = false) => setToast({ text, canUndo, id: nextId.current++ }), []);
  const shell = useMemo(() => ({ draft, setDraft, trace, notify, ready }), [draft, trace, notify, ready]);

  return (
    <ShellContext value={shell}>
      {children}
      <div className="toasts" role="status">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.text}</span>
            {toast.canUndo && <button onClick={() => { undo(); setToast(null); }}>Undo</button>}
            <button className="icon-button" aria-label="Dismiss" onClick={() => setToast(null)}><Icon name="close" size={16} /></button>
          </div>
        )}
      </div>
    </ShellContext>
  );
}
