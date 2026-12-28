import type { RefObject } from "react";
import { Icon } from "./Icon";
import type { OrbitHandle } from "./scene/Orbit";

/** Buttons for people who can't, or don't know to, scroll and pinch. */
export function ViewButtons({ view }: { view: RefObject<OrbitHandle | null> }) {
  return (
    <div className="view-buttons" role="group" aria-label="Zoom">
      <button aria-label="Zoom in" title="Zoom in" onClick={() => view.current?.zoom(0.8)}><Icon name="plus" /></button>
      <button aria-label="Zoom out" title="Zoom out" onClick={() => view.current?.zoom(1.25)}><Icon name="minus" /></button>
      <button aria-label="Reset view" title="Reset view" onClick={() => view.current?.reset()}><Icon name="reset" /></button>
    </div>
  );
}
