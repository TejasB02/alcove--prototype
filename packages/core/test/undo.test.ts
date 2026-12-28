import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sampleHome } from "../src";
import { sampleSaved, useRoom } from "../src/store";
import { redo, trackUndo, undo, useUndo } from "../src/undo";

const room = () => useRoom.getState();
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  room().restore(sampleSaved());
  useUndo.setState({ past: [], future: [] });
  stop = trackUndo();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("undo", () => {
  it("takes back and puts back an added piece", () => {
    room().add("wren-chair");
    expect(room().placements).toHaveLength(2);
    undo();
    expect(room().placements).toHaveLength(1);
    redo();
    expect(room().placements).toHaveLength(2);
  });

  it("treats one drag as one step, and a later drag as another", () => {
    room().move("first", 1600, 450);
    room().move("first", 1700, 450);
    vi.advanceTimersByTime(2000);
    room().move("first", 1800, 450);
    expect(useUndo.getState().past).toHaveLength(2);
    undo();
    expect(room().placements[0]!.x).toBe(1700);
    undo();
    expect(room().placements[0]!.x).toBe(1500);
  });

  it("ignores going into another room, and returns to the room that changed", () => {
    room().remove("first");
    room().enterRoom("bedroom");
    expect(useUndo.getState().past).toHaveLength(1);
    undo();
    expect(room().activeRoom).toBe("living");
    expect(room().placements).toHaveLength(1);
  });

  it("brings back a home that was replaced, furniture and all", () => {
    const mine = { ...sampleHome, rooms: sampleHome.rooms.slice(0, 1) };
    room().setHome(mine);
    room().add("ada-sofa");
    room().setHome({ ...sampleHome });
    expect(room().placements).toHaveLength(0);
    undo();
    expect(room().home).toBe(mine);
    expect(room().placements).toHaveLength(1);
  });

  it("starts afresh when a first home replaces the sample flat", () => {
    room().remove("first");
    room().setHome({ ...sampleHome });
    expect(useUndo.getState().past).toHaveLength(0);
  });

  it("forgets what could be redone after a new change, and keeps the typed doorway", () => {
    room().rotate("first");
    room().setAccessWidth(800);
    undo();
    expect(room().accessWidth).toBe(800);
    room().remove("first");
    redo();
    expect(room().placements).toHaveLength(0);
  });

  it("does nothing when there is nothing to undo", () => {
    undo();
    redo();
    expect(room().placements).toHaveLength(1);
  });
});
