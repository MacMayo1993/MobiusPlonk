/** Leave room for margins and the two gaps between the three offers.
 * A small dead zone stops camera sway switching layouts on every pass. */
export function shopLayout(
  width: number,
  height: number,
  projectedWidth: number,
  previous?: string,
) {
  const cardWidth = (projectedWidth * 0.89) / 3;
  if (width > height && width >= 410 && cardWidth < (previous === 'spread' ? 105 : 100))
    return 'spread';
  if (projectedWidth < (previous === 'compact' ? 390 : 380)) return 'compact';
  return 'projected';
}

export function fitShopPage(
  page: HTMLElement,
  width: number,
  height: number,
  projectedWidth: number,
  top: number,
  scale: number,
) {
  const layout = shopLayout(width, height, projectedWidth, page.dataset.layout);
  if (page.dataset.layout !== layout) page.dataset.layout = layout;
  const size = layout === 'projected' ? Math.max(1, Math.ceil(105 / scale) / 100) : 1;
  const css = page.style;
  const set = (key: string, value: string) => {
    if (css.getPropertyValue(key) !== value) css.setProperty(key, value);
  };
  set('--leaf-unit', size + 'px');
  if (layout === 'compact') set('--leaf-top', Math.round(top) + 'px');
}
