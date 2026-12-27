import { useState } from "react";
import { doorOnWall, IncompleteScan, longestWall, roomFromPlan, straighten, type Point, type Room, type Segment } from "./index";

export type PlanStep = "corners" | "doors" | "length";

export const planSteps: Record<PlanStep, { title: string; help: string }> = {
  corners: { title: "Mark the corners", help: "Tap each corner of the room, going round in order." },
  doors: { title: "Mark the doors", help: "Tap both ends of each doorway. Skip this if there aren't any." },
  length: { title: "Set the scale", help: "Type the real length of the highlighted wall." },
};

/** The steps for tracing a room on a floor plan image, shared by the web and phone screens. */
export function usePlanTrace() {
  const [step, setStep] = useState<PlanStep>("corners");
  const [corners, setCorners] = useState<Point[]>([]);
  const [doorEnds, setDoorEnds] = useState<Point[]>([]);

  const doors: Segment[] = [];
  for (let i = 0; i + 1 < doorEnds.length; i += 2) doors.push(doorOnWall(doorEnds[i]!, doorEnds[i + 1]!, corners));
  const halfDoor = doorEnds.length % 2 === 1 ? doorEnds.at(-1)! : null;

  return {
    step,
    corners,
    doors,
    /** First end of a door that still needs its second. */
    halfDoor,
    scaleWall: step === "length" ? longestWall(corners) : null,
    canContinue: step === "corners" ? corners.length >= 3 : halfDoor === null,
    canUndo: step === "corners" ? corners.length > 0 : step === "doors" && doorEnds.length > 0,
    tap(point: Point) {
      if (step === "corners") setCorners([...corners, point]);
      if (step === "doors") setDoorEnds([...doorEnds, point]);
    },
    /** Corners can be corrected until they have been squared up. */
    moveCorner(index: number, point: Point) {
      if (step === "corners") setCorners(corners.map((c, i) => (i === index ? point : c)));
    },
    undo() {
      if (step === "corners") setCorners(corners.slice(0, -1));
      if (step === "doors") setDoorEnds(doorEnds.slice(0, -1));
    },
    next() {
      if (step === "corners") {
        setCorners(straighten(corners));
        setStep("doors");
      } else {
        setStep("length");
      }
    },
    startAgain() {
      setCorners([]);
      setDoorEnds([]);
      setStep("corners");
    },
    /** Returns the room, or a message explaining what to fix. */
    finish(longestWallMm: number): { room: Room } | { problem: string } {
      try {
        return { room: roomFromPlan({ corners, doors, longestWallMm }) };
      } catch (e) {
        if (e instanceof IncompleteScan) return { problem: `${e.message} Start again and mark them once more.` };
        throw e;
      }
    },
  };
}
