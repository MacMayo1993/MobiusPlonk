import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { scoreBox } from './scoreLayout.ts';

/** Observe each line independently. A folded formula still has its natural size,
 * so the solver can expand it without probing layout or bouncing between sizes. */
export class ScoreLabel extends CSS2DObject {
  readonly box = scoreBox();
  clearance = 0;
  private readonly total: HTMLElement;
  private readonly formula: HTMLElement;
  private primary?: ResizeObserverSize;
  private secondary?: ResizeObserverSize;

  constructor(label: HTMLElement, total: HTMLElement, formula: HTMLElement) {
    super(label);
    this.renderOrder = 1;
    this.total = total;
    this.formula = formula;
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const size = entry.borderBoxSize[0];
        if (!size?.inlineSize) continue;
        if (entry.target === total) this.primary = size;
        else this.secondary = size;
      }
    });
    observer.observe(total);
    observer.observe(formula);
    this.addEventListener('removed', () => observer.disconnect());
  }

  measure(height: number): void {
    // The first frame precedes ResizeObserver delivery. Estimate in ems until
    // the actual font metrics arrive, including padding and border from .disc-score.
    const em = Math.max(10, Math.min(14, height * 0.0145));
    const b = this.box;
    b.totalWidth =
      Math.ceil(this.primary?.inlineSize ?? (this.total.textContent?.length ?? 0) * em * 0.8 + 6) +
      12;
    b.totalHeight = Math.ceil(this.primary?.blockSize ?? em * 1.3) + 6;
    b.formulaWidth = this.formula.hidden
      ? 0
      : Math.ceil(
          this.secondary?.inlineSize ?? (this.formula.textContent?.length ?? 0) * em * 0.63 + 2,
        ) + 12;
    b.formulaHeight = this.formula.hidden ? 0 : Math.ceil(this.secondary?.blockSize ?? em * 1.1);
  }
}
