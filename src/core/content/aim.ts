/**
 * The drop meter (design log, 2026-12-04). In a Contract a marker sweeps the launch line from
 * rail to rail and back; the player stops it to drop. Each drop's meter has a crit notch, which
 * adds a disc. It can also have red zones, which make the drop a negadisc (its payout comes off
 * the round score), but those are switched off for now (design log, 2026-12-05): every count
 * below is zero. Positions are thousandths of the launch line, left to right.
 */
export const AIM = {
  /** Meter positions run from 0 (left) to `span` (right). */
  span: 1000,
  /**
   * The launch line stops this far inside each rail, in cabinet units, so the outer disc of
   * a three-disc drop still clears the rail.
   */
  inset: 40,
  /** One pass from rail to rail at normal speed, in milliseconds. */
  sweepMs: 1500,
  /** Width of the crit notch. */
  critWidth: 70,
  /** Width of each red zone. */
  redWidth: 110,
  /** Clear space kept between two zones. */
  gap: 40,
  /** Red zones on the meter by round (index 0 is round one). Off for now. */
  redZones: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  /** Red zones in every Endless round. Off for now. */
  endlessRedZones: 0,
} as const;
