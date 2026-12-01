// Hover light: tells CSS where the pointer is inside each lit surface, as
// --mx and --my (pixels from the element's top-left). The glow itself is
// drawn in App.css under "Hover light"; this only supplies the position.
//
// Mouse and trackpad only: touch screens have no hover, so nothing runs there.

const LIT = [
  ".panel",
  ".button",
  ".icon-button",
  ".nav-item",
  ".account-link",
  ".stat-button",
  ".choice",
  ".demo-actor",
  ".ticket-summary",
  ".data-table tbody tr",
].join(", ");

export function startSpotlight() {
  if (typeof window === "undefined" || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  let frame = 0;
  let last = null;

  function paint() {
    frame = 0;
    const target = last?.target;
    // Screen position too: table rows paint their background cell by cell, so
    // they position the light against the viewport instead (App.css).
    document.documentElement.style.setProperty("--cx", `${Math.round(last.clientX)}px`);
    document.documentElement.style.setProperty("--cy", `${Math.round(last.clientY)}px`);
    // Update the hovered item and every lit surface around it (a row and its
    // panel both glow), at most once per animation frame.
    let element = target instanceof Element ? target.closest(LIT) : null;
    while (element) {
      const box = element.getBoundingClientRect();
      element.style.setProperty("--mx", `${Math.round(last.clientX - box.left)}px`);
      element.style.setProperty("--my", `${Math.round(last.clientY - box.top)}px`);
      element = element.parentElement?.closest(LIT) ?? null;
    }
  }

  document.addEventListener(
    "pointermove",
    (event) => {
      last = event;
      if (!frame) frame = requestAnimationFrame(paint);
    },
    { passive: true }
  );
}
