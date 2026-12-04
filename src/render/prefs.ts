/**
 * Live presentation preferences, shared by reference: every module reads the current value,
 * so a settings change applies on the next frame without rebuilding anything.
 */
export interface Prefs {
  /** No camera motion, particles, band rides or slow motion; crossings flash both rails. */
  reducedMotion: boolean;
  /** Score popups over the board. */
  popups: boolean;
  /** Full-screen colour washes. */
  flashes: boolean;
}
