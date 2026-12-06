import { readJson, writeText } from '../platform/storage.ts';

export type MotionSetting = 'system' | 'full' | 'reduced';

export const DROP_SPEEDS = [1, 2, 4];

export interface Settings {
  /** Playback speed for run drops. */
  readonly speed: number;
  readonly motion: MotionSetting;
  readonly flashes: boolean;
  readonly popups: boolean;
  readonly sound: boolean;
  /** 0..1 */
  readonly volume: number;
  /** Vibrate the phone on peg strikes, crossings and landings (where the browser can). */
  readonly haptics: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  speed: 1,
  motion: 'system',
  flashes: true,
  popups: true,
  sound: true,
  volume: 0.7,
  haptics: true,
};

const KEY = 'settings/v1';

export function loadSettings(): Settings {
  const loaded = readJson(KEY, DEFAULT_SETTINGS);
  const motion: MotionSetting = ['system', 'full', 'reduced'].includes(loaded.motion)
    ? loaded.motion
    : 'system';
  return {
    ...loaded,
    motion,
    speed: DROP_SPEEDS.includes(loaded.speed) ? loaded.speed : DEFAULT_SETTINGS.speed,
    volume: Math.min(1, Math.max(0, loaded.volume)),
    haptics: loaded.haptics !== false,
  };
}

export function saveSettings(settings: Settings): void {
  writeText(KEY, JSON.stringify(settings));
}
