import { readPlan, type GrayImage, type PlanWord } from "@alcove/core";

// Runs away from the page, so nothing freezes while a plan is read.
self.onmessage = ({ data }: MessageEvent<{ image: GrayImage; words: PlanWord[] }>) => {
  self.postMessage(readPlan(data.image, data.words));
};
