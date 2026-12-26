import { expect, it, vi, onTestFinished } from 'vitest';
import { scoreFlight } from './scoreFlight.ts';

function prepare(x = 200) {
  const prefs = { popups: true, flashes: true, reducedMotion: false };
  const node = {
    textContent: '',
    offsetWidth: 80,
    style: { setProperty: vi.fn(), transform: '' },
    classList: { toggle: vi.fn() },
    setAttribute: vi.fn(),
    remove: vi.fn(),
  };
  const append = vi.fn();
  vi.stubGlobal('document', {
    documentElement: { clientWidth: 360 },
    createElement: () => node,
    body: { append },
  });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const target = (top: number) => ({
    textContent: '42',
    animate: vi.fn(() => ({ cancel: vi.fn() })),
    getBoundingClientRect: () => ({ left: 20, top, width: 80, height: 30 }),
  });
  const live = target(10),
    summary = target(560);
  const cast = (value: typeof live) => value as unknown as HTMLElement;
  const fx = scoreFlight(cast(live), prefs, () => ({ x, y: 600 }));
  const landing = { row: 'bottom', bin: 2, points: 1e9 } as const;
  return { prefs, live, summary, node, fx, landing, append, cast };
}

it('follows the visible counter when a fast landing opens the recap without writing the score', () => {
  const { live, summary, node, fx, landing, cast } = prepare();
  fx.send(landing, false);
  fx.update(0.08);
  expect(node.style.transform).toBe('');
  fx.update(0.23);
  expect(node.textContent).toBe('1.00B');
  expect(node.style.transform).toContain('translate3d');
  fx.redirect(cast(summary));
  fx.update(0.248);
  const y = Number(node.style.transform.split(',')[1]!.split('px')[0]);
  expect(y).toBeCloseTo(575, -1);
  fx.update(0.05);
  fx.update(1);
  expect(node.remove).toHaveBeenCalledTimes(1);
  expect(live.animate).not.toHaveBeenCalled();
  expect(summary.animate).toHaveBeenCalledTimes(1);
  expect(summary.textContent).toBe('42');
  expect(live.textContent).toBe('42');
});

it('keeps debit signs and cancels in-flight labels and arrivals on skip or a settings change', () => {
  const { live, node, fx, landing, prefs, append } = prepare();
  fx.send(landing, true);
  expect(node.textContent).toBe('−1.00B');
  expect(node.classList.toggle).toHaveBeenCalledWith('debit', true);
  fx.clear();
  fx.update(1);
  expect(live.animate).not.toHaveBeenCalled();
  fx.send(landing, false);
  prefs.reducedMotion = true;
  fx.update(0.1);
  expect(node.remove).toHaveBeenCalledTimes(2);
  fx.send(landing, false);
  prefs.reducedMotion = false;
  prefs.popups = false;
  fx.send(landing, false);
  expect(append).toHaveBeenCalledTimes(2);
  prefs.popups = true;
  prefs.flashes = false;
  fx.send(landing, false);
  fx.update(1);
  expect(live.animate).not.toHaveBeenCalled();
});

it('keeps a long personal score inside the phone at either outside catcher', () => {
  for (const origin of [2, 358]) {
    const { fx, landing, node } = prepare(origin);
    fx.send(landing, false);
    fx.update(0.16);
    const center = Number(node.style.transform.match(/translate3d\(([^p]+)/)![1]);
    const scale = Number(node.style.transform.match(/scale\(([^)]+)/)![1]);
    expect(center - 40 * scale).toBeGreaterThanOrEqual(3.99);
    expect(center + 40 * scale).toBeLessThanOrEqual(356.01);
    fx.clear();
  }
});

it('uses a single HUD impression when three personal totals land in one frame', () => {
  const { live, node, fx, landing } = prepare();
  const measure = vi.spyOn(live, 'getBoundingClientRect');
  for (let i = 0; i < 3; i++) fx.send(landing, false);
  fx.update(1);
  expect(live.animate).toHaveBeenCalledTimes(1);
  expect(measure).toHaveBeenCalledTimes(1);
  expect(node.remove).toHaveBeenCalledTimes(3);
  expect(live.textContent).toBe('42');
});
