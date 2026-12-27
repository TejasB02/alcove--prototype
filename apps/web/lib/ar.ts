/** Browsers on iPhone and iPad that can open AR but don't say so when asked. */
const OTHER_IOS_BROWSERS = /CriOS\/|EdgiOS\/|FxiOS\//;

/** True on iPhones and iPads whose browser can open Apple's AR viewer. Computers are always false. */
export function canViewInRoom(): boolean {
  // iPads describe themselves as Macs, but only iPads have a touchscreen.
  const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isIos && (OTHER_IOS_BROWSERS.test(navigator.userAgent) || document.createElement("a").relList.supports("ar"));
}

/** Opens the piece in the camera view at its true size, with resizing turned off. */
export function viewInRoom(productId: string) {
  const link = document.createElement("a");
  link.rel = "ar";
  link.href = `/models/${productId}/model.usdz#allowsContentScaling=0`;
  // Safari only goes straight to the camera view when the link holds an image.
  link.append(document.createElement("img"));
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
}
