import { requireNativeModule } from "expo";
import type { RoomScan } from "@alcove/core";

/**
 * Implemented in ios/AlcoveArModule.swift and android/.../AlcoveArModule.kt.
 *
 * iPhone:  RoomPlan scans walls and doors (LiDAR phones only); AR Quick Look places furniture.
 * Android: the shopper marks each corner using ARCore; SceneView places furniture.
 */
interface AlcoveArModule {
  canScanRoom(): Promise<boolean>;
  canPlaceInRoom(): Promise<boolean>;
  scanRoom(): Promise<RoomScan | null>;
  placeInRoom(modelUri: string, name: string): Promise<void>;
}

const native = requireNativeModule<AlcoveArModule>("AlcoveAr");

export const canScanRoom = () => native.canScanRoom();
export const canPlaceInRoom = () => native.canPlaceInRoom();
/** Resolves to null if the shopper closes the scanner. */
export const scanRoom = () => native.scanRoom();
/** Shows a local model file at true size through the camera. */
export const placeInRoom = (modelUri: string, name: string) => native.placeInRoom(modelUri, name);
