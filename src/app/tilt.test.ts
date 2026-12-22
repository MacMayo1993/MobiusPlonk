import { afterEach, expect, it, vi } from 'vitest';
import { createSteering, leanForce, screenLean } from './tilt.ts';
import { loadSettings } from './settings.ts';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function phone(requestPermission?: () => Promise<string>) {
  vi.useFakeTimers();
  const device = Object.assign(new EventTarget(), {
    isSecureContext: true,
    DeviceOrientationEvent: { requestPermission },
    screen: { orientation: { angle: 0 } },
    setTimeout,
    clearTimeout,
  });
  vi.stubGlobal('window', device);
  const sensor = (gamma: number | null, beta = 0) => {
    device.dispatchEvent(Object.assign(new Event('deviceorientation'), { gamma, beta }));
  };
  return { device, sensor, controls: createSteering() };
}

it('projects the screen axis and uses a symmetric dead zone and capped response', () => {
  expect([0, 2, 3, 5, 10, 15, 20, 40, -3, -10, -50].map(leanForce)).toEqual([
    0, 0, 0, 20, 50, 80, 120, 120, 0, -50, -120,
  ]);
  expect(screenLean(0, 11, 0)).toBeCloseTo(11);
  expect(screenLean(0, 11, 180)).toBeCloseTo(-11);
  expect(screenLean(11, 0, 90)).toBeCloseTo(11);
  expect(screenLean(11, 0, 270)).toBeCloseTo(-11);
  expect(screenLean(110, -15, 0)).toBeCloseTo(screenLean(70, 15, 0));
});

it('ignores invalid samples, centers on grip, filters jitter and resets on rotation or stale data', async () => {
  const { sensor, controls, device } = phone();
  await controls.select('tilt', true);
  sensor(null);
  sensor(8);
  sensor(10);
  expect(controls.update(1)).toBe(0);
  sensor(28);
  const first = controls.update(0.016);
  expect(first).toBeGreaterThan(0);
  expect(first).toBeLessThan(120);
  expect(controls.update(1)).toBe(120);
  controls.recenter();
  expect(controls.update(1)).toBe(0);
  sensor(8);
  expect(controls.update(1)).toBe(-120);
  device.screen.orientation.angle = 90;
  sensor(3, 15);
  expect(controls.update(1)).toBe(0);
  sensor(3, 25);
  expect(controls.update(1)).toBe(50);
  vi.advanceTimersByTime(1700);
  expect(controls.update(1)).toBe(0);
  controls.reset();
  sensor(5, 35);
  expect(controls.update(1)).toBe(0);
});

it('never prompts on load and remembers a working sensor across a saved preference', async () => {
  const request = vi.fn(async () => 'granted');
  const { sensor, controls } = phone(request);
  expect(loadSettings().steering).toBe('touch');
  await controls.select('tilt');
  expect(request).not.toHaveBeenCalled();
  sensor(0);
  sensor(-15);
  expect(controls.update(1)).toBe(-80);
  await controls.select('off');
  sensor(20);
  expect(controls.update(1)).toBe(0);
});

it('asks from a tap and falls back to touch or keys when denied', async () => {
  const request = vi.fn(async () => 'denied');
  const { controls, sensor } = phone(request);
  const status = vi.fn();
  controls.observe(status);
  await controls.select('tilt', true);
  expect(request).toHaveBeenCalledOnce();
  expect(status).toHaveBeenLastCalledWith(expect.stringContaining('blocked'), undefined);
  sensor(0);
  sensor(25);
  expect(controls.update(1)).toBe(0);
  controls.key('ArrowRight', true);
  expect(controls.update(1)).toBe(120);
  controls.touch(-0.5);
  expect(controls.update(1)).toBe(-60);
  controls.release();
  expect(controls.update(1)).toBe(0);
});

it('discards a late permission response after the player switches to touch', async () => {
  const { controls, sensor } = phone(async () => 'granted');
  const pending = controls.select('tilt', true);
  await controls.select('touch');
  await pending;
  sensor(0);
  sensor(-26);
  expect(controls.update(1)).toBe(0);
});
