import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let answer: () => Promise<'granted' | 'denied'>;
const saved = new Map<string, string>();

beforeEach(() => {
  vi.resetModules();
  saved.clear();
  const localStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, text: string) => void saved.set(key, text),
  };
  vi.stubGlobal('localStorage', localStorage);
  vi.stubGlobal('window', {
    localStorage,
    DeviceOrientationEvent: { requestPermission: () => answer() },
  });
});
afterEach(() => vi.unstubAllGlobals());

const load = () => import('./cardMotion.ts');

it('asks an iPhone once, and remembers the yes', async () => {
  answer = () => Promise.resolve('granted');
  const motion = await load();
  expect(motion.mustAskForMotion()).toBe(true);
  expect(await motion.askForMotion()).toBe(true);
  expect(motion.mustAskForMotion()).toBe(false);
  expect([...saved.values()]).toEqual(['on']);
});

it('stops asking after a no', async () => {
  answer = () => Promise.resolve('denied');
  const motion = await load();
  expect(await motion.askForMotion()).toBe(false);
  expect(motion.mustAskForMotion()).toBe(false);
});

it('can ask again when the browser wanted a tap first', async () => {
  answer = () => Promise.reject(new Error('NotAllowedError'));
  const motion = await load();
  expect(await motion.askForMotion()).toBe(false);
  expect(motion.mustAskForMotion()).toBe(true);
});

it('asks nothing of a phone that already sends tilt, or has none to send', async () => {
  const motion = await load();
  motion.motionArrived();
  expect(motion.mustAskForMotion()).toBe(false);
  vi.resetModules();
  vi.stubGlobal('window', {});
  expect((await load()).mustAskForMotion()).toBe(false);
});
