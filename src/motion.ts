export const easeOut = "cubic-bezier(.23,1,.32,1)";
export function motionAllowed() {
  return document.documentElement.dataset.input !== "keyboard" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
export function confirmReaction(element: HTMLElement) {
  if (!motionAllowed()) return;
  element.getAnimations().forEach(animation => animation.cancel());
  element.animate([{ transform: "scale(1)" }, { transform: "translateY(-2px) scale(1.09)", offset: .4 }, { transform: "scale(1)" }], { duration: 240, easing: easeOut });
}
