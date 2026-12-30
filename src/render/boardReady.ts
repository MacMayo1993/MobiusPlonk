/** On a slow connection the board is shown on the stand-in sky after this many milliseconds. */
export const PAINTING_WAIT = 2500;

/**
 * Says once when the board can be shown: it has been drawn against its own painting, or the painting
 * has kept it waiting too long. The wait is a timer and not a count of frames, because under a page
 * or dialog the stage stops drawing (`coveredFrames.ts`), and the loading screen would then stay up
 * over the very dialog that has to be closed.
 */
export function boardReady(announce: () => void) {
  let painted = false;
  let done = false;
  let limit: number | undefined;
  const finish = (): void => {
    if (done) return;
    done = true;
    window.clearTimeout(limit);
    announce();
  };
  return {
    /** The first painting is in, or has failed and left the stand-in sky. The next draw shows it. */
    painted(): void {
      painted = true;
    },
    /** A frame is on the canvas. The first one starts the wait. */
    drawn(): void {
      if (done) return;
      if (painted) finish();
      else limit ??= window.setTimeout(finish, PAINTING_WAIT);
    },
    dispose(): void {
      done = true;
      window.clearTimeout(limit);
    },
  };
}
