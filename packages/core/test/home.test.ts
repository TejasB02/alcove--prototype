import { beforeEach, describe, expect, it } from "vitest";
import { checkFit, homeFromRoom, joinRooms, products, removeRoom, roomAt, roomOf, routeBetween, sampleHome, sampleRoom } from "../src/index";
import { layoutOf, toSave, useRoom } from "../src/store";

const ada = products.find((p) => p.id === "ada-sofa")!;

describe("a home with several rooms", () => {
  it("gives each room from its own corner", () => {
    const { outline } = roomOf(sampleHome, "kitchen");
    expect(Math.min(...outline.map((p) => p.x))).toBe(0);
    expect(Math.max(...outline.map((p) => p.x))).toBe(2880);
  });

  it("keeps the floor clear where a door opens, but not under a window", () => {
    const room = roomOf(sampleHome, "bedroom");
    expect(room.keepClear).toHaveLength(1);
    const { width, depth } = room.keepClear[0]!;
    expect([width, depth]).toEqual([762, 762]);
    const at = (x: number, y: number) => checkFit(room, { placement: { id: "a", productId: ada.id, x, y, rotation: 0 }, size: ada.size }, []);
    expect(at(3000, 400).blocks).toEqual(["door-1"]);
    expect(at(1900, 3000).fits).toBe(true);
  });

  it("keeps less clear on the side a door doesn't open into", () => {
    const depths = roomOf(sampleHome, "hall").keepClear.map((k) => Math.min(k.width, k.depth)).sort();
    expect(depths).toEqual([600, 600, 600, 880]);
  });

  it("finds the way between rooms", () => {
    expect(routeBetween(sampleHome, "bathroom", "kitchen")!.map((o) => o.id)).toEqual(["bathroom-door", "living-door", "archway"]);
    expect(routeBetween({ ...sampleHome, openings: [] }, "bathroom", "kitchen")).toBeNull();
  });

  it("knows which room a point is in", () => {
    expect(roomAt(sampleHome, { x: 5000, y: 1000 })!.id).toBe("kitchen");
    expect(roomAt(sampleHome, { x: 4260, y: 100 })).toBeNull();
  });

  it("leaves a measured room exactly as it was", () => {
    expect(roomOf(homeFromRoom(sampleRoom), "room")).toEqual(sampleRoom);
  });
});

describe("moving between rooms", () => {
  beforeEach(() => useRoom.setState(useRoom.getInitialState(), true));

  it("remembers what is in each room", () => {
    const { add, setFinish, enterRoom } = useRoom.getState();
    enterRoom("bedroom");
    expect(useRoom.getState().placements).toEqual([]);
    add("moss-chair");
    setFinish({ walls: "ink" });
    enterRoom("living");
    expect(useRoom.getState().placements.map((p) => p.productId)).toEqual(["ada-sofa"]);
    expect(layoutOf(useRoom.getState(), "bedroom").finish.walls).toBe("ink");
    enterRoom("bedroom");
    expect(useRoom.getState().placements.map((p) => p.productId)).toEqual(["moss-chair"]);
  });

  it("comes back the same after saving", () => {
    useRoom.getState().enterRoom("bedroom");
    useRoom.getState().add("moss-chair");
    const saved = toSave(useRoom.getState());
    useRoom.setState(useRoom.getInitialState(), true);
    useRoom.getState().restore(JSON.parse(JSON.stringify(saved)));
    expect(toSave(useRoom.getState())).toEqual(saved);
  });

  it("starts a new home in its living room", () => {
    useRoom.getState().setHome(sampleHome);
    expect(useRoom.getState()).toMatchObject({ activeRoom: "living", placements: [], isOwnRoom: true });
  });
});

describe("correcting a home", () => {
  it("joins two rooms split by mistake", () => {
    const joined = joinRooms(sampleHome, "archway");
    expect(joined.rooms.map((r) => r.id)).toEqual(["living", "hall", "bedroom", "bathroom"]);
    expect(joined.openings.find((o) => o.id === "kitchen-window")!.rooms).toEqual(["living", null]);
    expect(Math.max(...joined.rooms[0]!.outline.map((p) => p.x))).toBe(7200);
  });

  it("removes a room but keeps the doors that led to it", () => {
    const smaller = removeRoom(sampleHome, "bathroom");
    expect(smaller.openings.find((o) => o.id === "bathroom-door")).toMatchObject({ rooms: ["hall", null], swing: { into: null } });
    expect(smaller.openings.some((o) => o.id === "bathroom-window")).toBe(false);
  });
});
