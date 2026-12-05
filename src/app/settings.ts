import { readJson, writeText } from '../platform/storage.ts';

export type MotionSetting = 'system' | 'full' | 'reduced';

export interface Settings {
  /** Playback speed for drops (GDD §3 allows 2×). */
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
    speed: loaded.speed === 2 ? 2 : 1,
    volume: Math.min(1, Math.max(0, loaded.volume)),
    haptics: loaded.haptics !== false,
  };
}

export function saveSettings(settings: Settings): void {
  writeText(KEY, JSON.stringify(settings));
}
