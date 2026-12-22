const NS = 'http://www.w3.org/2000/svg';

/**
 * A curve of light from the PLONK to the thumb, bowed by the steering force. `from` and `thumb`
 * are pixels inside the board; `pull` runs -1 to 1.
 */
export function ribbonPath(
  from: { readonly x: number; readonly y: number },
  thumb: { readonly x: number; readonly y: number },
  pull: number,
): string {
  const midX = (from.x + thumb.x) / 2;
  const midY = (from.y + thumb.y) / 2;
  const span = Math.min(160, Math.abs(thumb.x - from.x) + Math.abs(thumb.y - from.y));
  // Leave the PLONK in the direction of the lean, then fall in to the thumb.
  const x = midX + pull * span * 0.35;
  const y = midY - Math.abs(pull) * span * 0.3;
  const n = (value: number): string => value.toFixed(1);
  return `M${n(from.x)} ${n(from.y)}Q${n(x)} ${n(y)} ${n(thumb.x)} ${n(thumb.y)}`;
}

export function mountSteerRibbon(board: HTMLElement) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'steer-ribbon');
  svg.setAttribute('aria-hidden', 'true');
  const glow = document.createElementNS(NS, 'path');
  const core = document.createElementNS(NS, 'path');
  const thumb = document.createElementNS(NS, 'circle');
  thumb.setAttribute('r', '26');
  glow.setAttribute('class', 'glow');
  svg.append(glow, core, thumb);
  svg.style.display = 'none';
  board.append(svg);
  let box: DOMRect | null = null;
  let at: { x: number; y: number } | null = null;
  let shown = false;
  const hide = (): void => {
    if (!shown) return;
    shown = false;
    svg.style.display = 'none';
  };
  return {
    /** Where the thumb is, in client pixels; null once it lifts. */
    hold(x: number, y: number): void {
      // Measured here, in the pointer event, so the frame loop never forces a layout.
      box = board.getBoundingClientRect();
      at = { x: x - box.left, y: y - box.top };
    },
    drop(): void {
      at = null;
      hide();
    },
    held: () => at !== null,
    /** `x`, `y`: the PLONK in client pixels. */
    draw(x: number, y: number, pull: number): void {
      if (!at || !box) return hide();
      if (!shown) {
        shown = true;
        svg.style.display = '';
      }
      const path = ribbonPath({ x: x - box.left, y: y - box.top }, at, pull);
      glow.setAttribute('d', path);
      core.setAttribute('d', path);
      thumb.setAttribute('cx', at.x.toFixed(1));
      thumb.setAttribute('cy', at.y.toFixed(1));
      svg.style.opacity = (0.35 + 0.65 * Math.abs(pull)).toFixed(2);
    },
    hide,
  };
}
