import type { Stop } from '../app/plonkHistory.ts';
import { compactScore, score } from './dom.ts';
import { CLIP_SIZE } from './clipPlan.ts';

const { width: W, height: H } = CLIP_SIZE;
/** Clip milliseconds a hit's caption stays up. */
const CAPTION_MS = 1100;

export interface ClipWords {
  /** 'Level 3 · Closing'. */
  readonly place: string;
  /** Set when this drop beat the player's record. */
  readonly record: boolean;
}

export interface ClipCaption {
  readonly text: string;
  readonly points: number;
  readonly at: number;
}

/** Lays the score and names over a replay frame. Allocates nothing that outlives the frame. */
export function createClipFrame(canvas: HTMLCanvasElement, words: ClipWords) {
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false })!;
  const face = getComputedStyle(document.documentElement).getPropertyValue('--display') || 'serif';
  const top = g.createLinearGradient(0, 0, 0, 400);
  top.addColorStop(0, 'rgb(12 9 14 / 0.88)');
  top.addColorStop(0.55, 'rgb(12 9 14 / 0.6)');
  top.addColorStop(1, 'rgb(12 9 14 / 0)');
  const foot = g.createLinearGradient(0, H - 330, 0, H);
  foot.addColorStop(0, 'rgb(12 9 14 / 0)');
  foot.addColorStop(1, 'rgb(12 9 14 / 0.88)');
  const text = (words: string, y: number, size: number, colour: string, weight = 700) => {
    g.font = `${weight} ${size}px ${face}`;
    // Long scores shrink to the frame, never out of it.
    const wide = g.measureText(words).width;
    if (wide > W - 72) g.font = `${weight} ${(size * (W - 72)) / wide}px ${face}`;
    g.fillStyle = colour;
    g.fillText(words, W / 2, y);
  };
  return {
    draw(
      picture: HTMLCanvasElement,
      stop: Stop,
      ms: number,
      landed: number,
      caption: ClipCaption | null,
      punch: number,
    ): void {
      g.drawImage(picture, 0, 0, W, H);
      g.fillStyle = top;
      g.fillRect(0, 0, W, 400);
      g.fillStyle = foot;
      g.fillRect(0, H - 330, W, 330);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const done = ms >= landed;
      g.save();
      g.translate(W / 2, 150);
      g.scale(1 + punch * 0.12, 1 + punch * 0.12);
      g.translate(-W / 2, -150);
      text(
        stop.points < 1e9 ? score(stop.points) : compactScore(stop.points),
        150,
        done ? 168 : 138,
        done ? '#ffd873' : '#fff6e2',
      );
      g.restore();
      text(done && words.record ? 'points · New best drop' : 'points', 258, 40, '#f0dcb4', 600);
      if (caption && ms - caption.at < CAPTION_MS) {
        g.globalAlpha = Math.min(1, (CAPTION_MS - (ms - caption.at)) / 260);
        text(caption.text, H - 246, 42, '#fff6e2', 600);
        if (caption.points)
          text(
            `${caption.points > 0 ? '+' : '−'}${compactScore(Math.abs(caption.points))}`,
            H - 188,
            58,
            caption.points > 0 ? '#ffd873' : '#ff9d86',
          );
        g.globalAlpha = 1;
      }
      text('PLÖNK', H - 104, 74, '#fff6e2');
      text(words.place, H - 46, 32, '#f0dcb4', 600);
    },
  };
}
