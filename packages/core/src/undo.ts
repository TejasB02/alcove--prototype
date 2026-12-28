import { create } from "zustand";
import { toSave, useRoom, type RoomState, type SavedHome } from "./store";

const MOST_STEPS = 50;
/** Moves of one piece closer together than this are one drag. */
const DRAG_PAUSE_MS = 700;

/** What can be undone and redone, oldest first. */
export const useUndo = create<{ past: SavedHome[]; future: SavedHome[] }>(() => ({ past: [], future: [] }));

let restoring = false;

/** The piece that moved, if that is all that happened. */
function movedPiece(now: RoomState, before: RoomState): string | null {
  if (now.home !== before.home || now.finish !== before.finish || now.placements.length !== before.placements.length) return null;
  const changed = now.placements.filter((p, i) => p !== before.placements[i]);
  const [piece] = changed;
  const old = before.placements.find((p) => p.id === piece?.id);
  return piece && old && changed.length === 1 && old.rotation === piece.rotation ? piece.id : null;
}

/** Going into another room changes nothing, and the doorway width belongs to its text box. */
function isChange(now: RoomState, before: RoomState): boolean {
  if (now.home !== before.home) return true;
  if (now.activeRoom !== before.activeRoom) return false;
  return now.placements !== before.placements || now.finish !== before.finish;
}

/** Remembers every change to the home from now on. Returns a function that stops. */
export function trackUndo(): () => void {
  let last: { piece: string | null; at: number } = { piece: null, at: 0 };
  return useRoom.subscribe((now, before) => {
    if (restoring || !isChange(now, before)) return;
    // Leaving the sample flat for a first home is a fresh start, not something to undo.
    if (now.home !== before.home && !before.isOwnRoom) {
      useUndo.setState({ past: [], future: [] });
      return;
    }
    const piece = movedPiece(now, before);
    const sameDrag = piece !== null && piece === last.piece && Date.now() - last.at < DRAG_PAUSE_MS;
    last = { piece, at: Date.now() };
    const { past } = useUndo.getState();
    useUndo.setState({ past: sameDrag ? past : [...past, toSave(before)].slice(-MOST_STEPS), future: [] });
  });
}

function step(from: "past" | "future", to: "past" | "future") {
  const steps = useUndo.getState();
  const target = steps[from].at(-1);
  if (!target) return;
  const now = useRoom.getState();
  restoring = true;
  now.restore({ ...target, accessWidth: now.accessWidth });
  restoring = false;
  useUndo.setState({ [from]: steps[from].slice(0, -1), [to]: [...steps[to], toSave(now)] });
}

export const undo = () => step("past", "future");
export const redo = () => step("future", "past");
