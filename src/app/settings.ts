import { readJson, writeText } from '../platform/storage.ts';

export type SteeringMode = 'off' | 'touch' | 'tilt';
export type MotionSetting = 'system' | 'full' | 'reduced';

export const DROP_SPEEDS = [1, 2, 4];

export interface Settings {
  readonly steering: SteeringMode;
  /** Playback speed for run drops. */
  readonly speed: number;
  readonly motion: MotionSetting;
  readonly flashes: boolean;
  readonly popups: boolean;
  /** Stop on the full results sheet after every drop, instead of counting it on the board. */
  readonly fullResults: boolean;
  readonly sound: boolean;
  /** The bed that builds under a drop. */
  readonly music: boolean;
  /** 0..1 */
  readonly volume: number;
  /** Vibrate the phone on peg strikes, crossings and landings (where the browser can). */
  readonly haptics: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  steering: 'touch',
  speed: 1,
  motion: 'system',
  flashes: true,
  popups: true,
  fullResults: false,
  sound: true,
  music: true,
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
    steering: loaded.steering === 'tilt' || loaded.steering === 'touch' ? loaded.steering : 'off',
    motion,
    speed: DROP_SPEEDS.includes(loaded.speed) ? loaded.speed : DEFAULT_SETTINGS.speed,
    volume: Math.min(1, Math.max(0, loaded.volume)),
    haptics: loaded.haptics !== false,
    music: loaded.music !== false,
    fullResults: loaded.fullResults === true,
  };
}

export function saveSettings(settings: Settings): void {
  writeText(KEY, JSON.stringify(settings));
}
