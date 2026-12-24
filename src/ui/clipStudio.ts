import type { Journey } from '../app/plonkHistory.ts';
import type { LedgerEvent } from '../core/index.ts';
import { createClipFrame, type ClipCaption, type ClipWords } from './clipFrame.ts';
import { CLIP_SIZE, clipFormat, clipPlan } from './clipPlan.ts';
import { button, el, score } from './dom.ts';
import type { ModalHost } from './modal.ts';
import type { HistoryView } from './plonkHistory.ts';
import { journeyTimeline } from './plonkTrail.ts';
import { replayScenes } from './replayHighlights.ts';
import { replayImpacts } from './replayImpacts.ts';
import './clipStudio.css';

const BITS_PER_SECOND = 6_000_000;

export interface ClipHost extends ClipWords {
  mount(host: HTMLElement): HistoryView;
  /** Play a recorded hit, so the clip has the drop's own sound. */
  hear(event: LedgerEvent): void;
  land(): void;
  /** 'Landed in ×4.0', or null for a landing with no catcher. */
  readonly catcher: string | null;
  /** The game's sound as a track, or null when it is off. */
  listen(): { readonly track: MediaStreamTrack; stop(): void } | null;
}

export const canClip = (journey: Journey): boolean =>
  journey.score.points > 0 && clipFormat() !== null;

/**
 * Records one PLONK's replay as a short portrait video, then offers it to the phone's share
 * sheet. The recorder runs in real time, so the player watches the clip being made. Nothing
 * leaves the device until they pick where to send it.
 */
export function openClipStudio(modals: ModalHost, journey: Journey, host: ClipHost): void {
  const points = score(journey.score.points);
  const body = el('div', 'modal-body clip-studio');
  const screen = el('div', 'clip-screen');
  const note = el('p', 'clip-note');
  note.setAttribute('role', 'status');
  const meter = el('progress', 'clip-meter');
  meter.max = 1;
  meter.setAttribute('aria-label', 'Making the clip');
  const actions = el('div', 'clip-actions');
  body.append(screen, meter, note, actions);
  const reduced = document.documentElement.dataset.motion === 'reduced';

  let stop: (() => void) | null = null;
  let url = '';
  const dropVideo = () => {
    if (url) URL.revokeObjectURL(url);
    url = '';
  };

  function record(): void {
    dropVideo();
    actions.replaceChildren();
    meter.hidden = false;
    meter.value = 0;
    note.textContent = 'Making your clip. Keep this page open.';
    const picture = el('div', 'clip-picture');
    const canvas = el('canvas', 'clip-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    screen.replaceChildren(picture, canvas);

    const viewer = host.mount(picture);
    const impacts = replayImpacts(journey.stops);
    const film = viewer.select(journey, impacts);
    const line = journeyTimeline(journey, film.endTick);
    const story = replayScenes(impacts, line.stopTimes, reduced);
    const best = impacts.featured;
    const plan = clipPlan(
      story.duration,
      best && { start: story.display[best.index]!, end: story.display[best.last]! },
    );
    const frame = createClipFrame(canvas, host);
    const source = picture.querySelector('canvas')!;
    let heard = -1;
    let caption: ClipCaption | null = null;
    let punchAt = -Infinity;
    function paint(ms: number, live: boolean): void {
      const now = plan.at(ms);
      const { time, row, cue } = story.sample(now);
      const index = row ?? line.at(Math.max(0, time)).stop;
      const at = journey.stops[index]!;
      film.draw(line.tickAt(time), at, index, !reduced, undefined, cue, {
        ms: now,
        times: story.display,
      });
      for (; heard < index; heard++) {
        const next = journey.stops[heard + 1]!;
        const reward = impacts.rewards[heard + 1];
        if (reward && (reward.special || reward === impacts.best || next.bin))
          caption = {
            text: (next.bin && host.catcher) || reward.stop.label,
            points: reward.points,
            at: ms,
          };
        if (next.points !== journey.stops[heard]?.points) punchAt = ms;
        if (live && next.effect) host.hear(next.effect);
        if (live && next.bin) host.land();
      }
      const punch = reduced ? 0 : Math.max(0, 1 - (ms - punchAt) / 260);
      frame.draw(source, at, ms, plan.landed, caption, punch);
    }

    let handle = 0;
    let closed = false;
    const sound = host.listen();
    const stream = canvas.captureStream(30);
    if (sound) stream.addTrack(sound.track);
    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: clipFormat()!,
      videoBitsPerSecond: BITS_PER_SECOND,
    });
    /** Hand the board's canvas back before anything else uses it. */
    function release(): void {
      if (closed) return;
      closed = true;
      stop = null;
      cancelAnimationFrame(handle);
      document.removeEventListener('visibilitychange', hidden);
      viewer.close();
      sound?.stop();
      for (const track of stream.getTracks()) track.stop();
    }
    function abandon(why: string): void {
      recorder.onstop = recorder.onerror = null;
      if (recorder.state !== 'inactive') recorder.stop();
      release();
      if (!why) return;
      meter.hidden = true;
      note.textContent = why;
      actions.replaceChildren(button('Try again', 'btn btn-primary', record));
    }
    // A hidden page stops drawing, which would freeze the clip part way through.
    const hidden = () => {
      if (document.hidden) abandon('The clip stopped because the page was hidden.');
    };
    document.addEventListener('visibilitychange', hidden);
    stop = () => abandon('');
    recorder.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    recorder.onerror = () => abandon('This browser could not record the clip.');
    recorder.onstop = () => {
      release();
      // Codec details make some share sheets refuse the file.
      const type = recorder.mimeType.split(';')[0] || 'video/webm';
      const name = `plonk-${journey.score.points}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
      show(new File(chunks, name, { type }));
    };

    // Draw once before recording, so building the replay is not the clip's first second.
    paint(0, false);
    heard = -1;
    handle = requestAnimationFrame((start) => {
      let last = start;
      let ms = 0;
      try {
        recorder.start();
      } catch {
        abandon('This browser could not record the clip.');
        return;
      }
      function advance(now: number): void {
        ms += Math.max(0, Math.min(now - last, 100));
        last = now;
        paint(Math.min(ms, plan.length), true);
        meter.value = Math.min(1, ms / plan.length);
        if (ms < plan.length) handle = requestAnimationFrame(advance);
        else recorder.stop();
      }
      handle = requestAnimationFrame(advance);
    });
  }

  function show(file: File): void {
    meter.hidden = true;
    url = URL.createObjectURL(file);
    const video = el('video', 'clip-video');
    video.src = url;
    video.controls = video.loop = video.playsInline = true;
    // Muted so it can start by itself. The player can turn the sound on.
    video.muted = true;
    video.autoplay = !reduced;
    video.width = CLIP_SIZE.width;
    video.height = CLIP_SIZE.height;
    video.setAttribute('aria-label', `Clip of a ${points} point PLONK`);
    screen.replaceChildren(video);
    const save = button('Save video', 'btn', () => {
      const link = el('a');
      link.href = url;
      link.download = file.name;
      link.click();
    });
    const parcel = {
      files: [file],
      title: 'PLÖNK',
      text: `${points} points with one PLONK. Beat that: ${location.origin}${location.pathname}`,
    };
    if (navigator.canShare?.({ files: [file] })) {
      note.textContent = 'Your clip is ready.';
      const share = button('Share clip', 'btn btn-primary', () => {
        navigator.share(parcel).catch((error: unknown) => {
          // Closing the share sheet is not a failure.
          if (error instanceof DOMException && error.name === 'AbortError') return;
          note.textContent = 'Sharing did not work here. Save the video instead.';
        });
      });
      actions.replaceChildren(save, share);
      share.focus({ preventScroll: true });
    } else {
      note.textContent = 'Your clip is ready. Save it, then share it from your device.';
      save.classList.add('btn-primary');
      actions.replaceChildren(save);
      save.focus({ preventScroll: true });
    }
  }

  modals.open({
    title: 'Share clip',
    body,
    className: 'clip-dialog leaf-dialog',
    onClose() {
      stop?.();
      dropVideo();
    },
  });
  record();
}
