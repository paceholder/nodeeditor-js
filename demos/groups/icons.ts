// The frame's padlock and pin as small SVG pictures for the legend strip, drawn like the
// default group frame painter draws them in the title strip: closed and filled when on.
const SVG = "http://www.w3.org/2000/svg";

function icon(label: string, shapes: string, meaning: string): HTMLElement {
  const term = document.createElement("span");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("aria-hidden", "true");
  svg.style.cssText = "vertical-align:-2px;margin-right:4px";
  svg.innerHTML = shapes;
  term.append(svg, label);
  term.title = meaning;
  return term;
}

const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.5"';
const FILLED = 'fill="currentColor" stroke="currentColor" stroke-width="1.5"';

/** A closed padlock: a body and a shackle. */
export function padlockIcon(label: string): HTMLElement {
  return icon(
    label,
    `<rect x="3" y="7.7" width="10" height="6.7" ${FILLED}/>` +
      `<path d="M4.8 7.7 A3.2 3.2 0 0 1 11.2 7.7" ${STROKE}/>`,
    "padlock",
  );
}

/** An upright push pin: a head, a bar and a needle. */
export function pinIcon(label: string): HTMLElement {
  return icon(
    label,
    `<rect x="5.1" y="1.6" width="5.8" height="5.4" ${FILLED}/>` +
      `<path d="M2.9 7.4 H13.1 M8 7.4 V14.7" ${STROKE}/>`,
    "pin",
  );
}
