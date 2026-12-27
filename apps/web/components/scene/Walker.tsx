import { useEffect, useRef } from "react";
import { Raycaster, Vector2, type PerspectiveCamera } from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { roomAt, roomIn, type Home, type Point, type WalkMap } from "@alcove/core";

const EYE_LEVEL = 1.58;
/** Millimetres a second: an easy indoor pace. */
const PACE = 1900;
const TAP_PX = 8;
const WIDTH_OF_VIEW = (74 * Math.PI) / 180;
const KEYS: Record<string, [ahead: number, across: number]> = {
  ArrowUp: [1, 0], KeyW: [1, 0], ArrowDown: [-1, 0], KeyS: [-1, 0], KeyA: [0, -1], KeyD: [0, 1],
};
const TURNS: Record<string, number> = { ArrowLeft: 1, KeyQ: 1, ArrowRight: -1, KeyE: -1 };

const bearing = (from: Point, to: Point) => Math.atan2(from.x - to.x, from.y - to.y);
/** The shortest way round from one angle to another. */
const turnBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/**
 * Walking about at eye level: drag to look, tap the floor to go there, or use the keyboard. Asking for another room
 * walks there through the doors.
 */
export function Walker({ home, map, roomId, onRoom }: { home: Home; map: WalkMap; roomId: string; onRoom: (id: string) => void }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const { gl, scene, size, invalidate } = useThree();
  const me = useRef<{ at: Point; yaw: number; pitch: number } | null>(null);
  const trip = useRef<{ path: Point[]; look: number | null; room: string | null }>({ path: [], look: null, room: null });
  const keys = useRef(new Set<string>());
  const latest = useRef({ home, map, onRoom });
  latest.current = { home, map, onRoom };

  // Keeps the view as wide as a glance round a room, whatever the shape of the screen.
  useEffect(() => {
    const across = (2 * Math.atan((Math.tan(WIDTH_OF_VIEW / 2) * size.height) / size.width) * 180) / Math.PI;
    camera.fov = Math.min(82, Math.max(55, across));
    camera.near = 0.04;
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);

  useEffect(() => {
    const view = map.viewpoint(roomIn(home, roomId));
    if (!view) return;
    const look = bearing(view.at, view.facing);
    if (!me.current) {
      me.current = { at: view.at, yaw: look, pitch: -0.12 };
    } else if (roomAt(home, me.current.at)?.id !== roomId) {
      trip.current = { path: map.pathTo(me.current.at, view.at), look, room: roomId };
    }
    invalidate();
    // Only a new choice of room should set off a walk, not furniture moving about.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, roomId]);

  useEffect(() => {
    const canvas = gl.domElement;
    let press: { x: number; y: number; moved: boolean } | null = null;
    const down = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      press = { x: e.clientX, y: e.clientY, moved: false };
    };
    const move = (e: PointerEvent) => {
      if (!press || !me.current) return;
      const [dx, dy] = [e.clientX - press.x, e.clientY - press.y];
      if (!press.moved && Math.hypot(dx, dy) < TAP_PX) return;
      const perPixel = ((camera.fov * Math.PI) / 180 / canvas.clientHeight) * 1.15;
      me.current.yaw += dx * perPixel;
      me.current.pitch = Math.max(-1.1, Math.min(1, me.current.pitch + dy * perPixel));
      trip.current.look = null;
      press = { x: e.clientX, y: e.clientY, moved: true };
      invalidate();
    };
    const up = (e: PointerEvent) => {
      const tapped = press && !press.moved;
      press = null;
      if (!tapped || !me.current) return;
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      const hit = ray.intersectObjects(scene.children, true)[0];
      if (!hit) return;
      const path = latest.current.map.pathTo(me.current.at, { x: hit.point.x * 1000, y: hit.point.z * 1000 });
      trip.current = { path, look: null, room: null };
      invalidate();
    };
    const cancel = () => { press = null; };
    const isTyping = (e: KeyboardEvent) => e.target instanceof HTMLElement && e.target.closest("input, textarea, select") !== null;
    const keyDown = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || !(e.code in KEYS || e.code in TURNS)) return;
      e.preventDefault();
      keys.current.add(e.code);
      trip.current = { path: [], look: null, room: null };
      invalidate();
    };
    const keyUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    const letGo = () => keys.current.clear();
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", letGo);
    return () => {
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", letGo);
    };
  }, [gl, camera, scene, invalidate]);

  useFrame((_, elapsed) => {
    const self = me.current;
    if (!self) return;
    // The first frame after a rest would otherwise be one long stride.
    const time = Math.min(elapsed, 0.05);
    const { map: floor, home: here, onRoom: report } = latest.current;
    const step = PACE * time;
    let busy = keys.current.size > 0;

    let [ahead, across, turn] = [0, 0, 0];
    for (const code of keys.current) {
      ahead += KEYS[code]?.[0] ?? 0;
      across += KEYS[code]?.[1] ?? 0;
      turn += TURNS[code] ?? 0;
    }
    self.yaw += turn * time * 1.7;
    if (ahead || across) {
      const scale = step / Math.hypot(ahead, across);
      const [sin, cos] = [Math.sin(self.yaw), Math.cos(self.yaw)];
      const [dx, dy] = [(-sin * ahead + cos * across) * scale, (-cos * ahead - sin * across) * scale];
      const stuck = !floor.canStand(self.at);
      // Slides along walls instead of stopping dead.
      for (const next of [{ x: self.at.x + dx, y: self.at.y + dy }, { x: self.at.x + dx, y: self.at.y }, { x: self.at.x, y: self.at.y + dy }]) {
        if (!stuck && !floor.canStand(next)) continue;
        self.at = next;
        break;
      }
    }

    const { path, look } = trip.current;
    if (path.length > 0) {
      busy = true;
      let left = step;
      while (left > 0 && path.length > 0) {
        const next = path[0]!;
        const distance = Math.hypot(next.x - self.at.x, next.y - self.at.y);
        if (distance <= left) {
          self.at = next;
          path.shift();
          left -= distance;
        } else {
          if (trip.current.room) self.yaw += turnBetween(self.yaw, bearing(self.at, next)) * Math.min(1, time * 4);
          self.at = { x: self.at.x + ((next.x - self.at.x) * left) / distance, y: self.at.y + ((next.y - self.at.y) * left) / distance };
          left = 0;
        }
      }
    } else if (look !== null) {
      const turnLeft = turnBetween(self.yaw, look);
      self.yaw += turnLeft * Math.min(1, time * 4);
      if (Math.abs(turnLeft) < 0.01) trip.current.look = null;
      else busy = true;
    }

    // On the way to a chosen room, the rooms in between don't count as visits.
    const room = roomAt(here, self.at);
    if (room && (trip.current.room === null || trip.current.room === room.id)) {
      trip.current.room = path.length > 0 ? trip.current.room : null;
      report(room.id);
    }
    camera.position.set(self.at.x / 1000, EYE_LEVEL, self.at.y / 1000);
    camera.rotation.set(self.pitch, self.yaw, 0, "YXZ");
    if (busy) invalidate();
  });
  return null;
}
