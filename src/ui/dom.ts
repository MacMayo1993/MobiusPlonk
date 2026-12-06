/** Small DOM helpers shared by the UI modules. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(
  label: string,
  className: string,
  onClick: (event: MouseEvent) => void,
): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

/** Restart a short scale-up on a number that just changed. */
export function bump(node: HTMLElement): void {
  node.classList.remove('bump');
  void node.offsetWidth;
  node.classList.add('bump');
}

export const money = (cash: number): string => `$${cash}`;
export const score = (value: number): string => value.toLocaleString('en-US');

/**
 * A score short enough for the phone HUD: exact below a million, then 12.3M, 4.56B, 7.89T and
 * scientific notation past that. The sign is kept. Exact values belong in labels and receipts.
 */
export function compactScore(value: number): string {
  const size = Math.abs(value);
  if (size < 1e6) return score(value);
  const sign = value < 0 ? '−' : '';
  if (size >= 1e15) return `${sign}${size.toExponential(2).replace('e+', 'e')}`;
  const [unit, mark] = size >= 1e12 ? [1e12, 'T'] : size >= 1e9 ? [1e9, 'B'] : [1e6, 'M'];
  const scaled = size / unit;
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  return `${sign}${scaled.toFixed(digits)}${mark}`;
}
