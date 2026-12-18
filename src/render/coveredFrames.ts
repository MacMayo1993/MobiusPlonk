/** Let the camera and landing effects settle before keeping the last presented
 * frame. The identity of the top sheet matters when opening nested dialogs. */
export function coveredFrames() {
  let previous: object | null = null;
  let remaining = 0;
  const wake = () => {
    remaining = 1.4;
  };
  return {
    wake,
    shouldDraw(cover: object | null, dt: number): boolean {
      if (cover !== previous) {
        previous = cover;
        wake();
      }
      if (!cover) return true;
      if (remaining <= 0) return false;
      remaining -= dt;
      return true;
    },
  };
}
