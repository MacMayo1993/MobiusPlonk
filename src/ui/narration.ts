import { el } from './dom.ts';

export function tutorialLettering(text: string): string {
  return text.normalize('NFC').toUpperCase().replaceAll('O', 'Ö');
}

/** Set each word's capital as a red versal, the way the book rubricates its initials. */
export function rubricate(node: HTMLElement, text: string): HTMLElement {
  text.split(' ').forEach((word, i) => {
    if (i) node.append(' ');
    node.append(el('span', 'versal', word.slice(0, 1)), word.slice(1));
  });
  return node;
}

type Ink = 'blue' | 'red' | 'cash' | 'points';
type Phrase = { text: string; tone?: Ink; bold?: true };
export type BookText = string | Phrase | readonly (string | Phrase)[];

export function bookInk(tone: Ink, text: string): Phrase {
  return { tone, text };
}

/** Set the ink before applying the book's uppercase and umlauts. */
function inkPhrases(script: BookText): Phrase[] {
  const pieces = typeof script === 'string' || 'text' in script ? [script] : script;
  const result: Phrase[] = [];
  for (const phrase of pieces) {
    if (typeof phrase !== 'string') {
      result.push(phrase);
      continue;
    }
    for (const part of phrase.split(/\b(blue|red)\b/gi)) {
      if (!part) continue;
      const face = part.toLowerCase();
      result.push(face === 'blue' || face === 'red' ? bookInk(face, part) : { text: part });
    }
  }
  return result;
}

/**
 * Running text is set in sentence case: the book's capitals are for labels, not paragraphs.
 * An inked word is always bold, so its colour reads at a glance.
 */
function letter({ text, tone, bold }: Phrase): string | HTMLElement {
  const printed = text.normalize('NFC');
  if (bold || tone) return el('strong', tone ? 'book-ink-' + tone : '', printed);
  return printed;
}

export function printBookText(node: HTMLElement, script: BookText): void {
  node.replaceChildren(...inkPhrases(script).map(letter));
}

/** Lay out the complete sentence first so the writing stays put as the ink appears. */
export function narrate(line: HTMLElement, script: BookText): void {
  const pieces = inkPhrases(script);
  const text = pieces.map((p) => p.text).join('');
  line.onclick = null;
  const announcement = el('span', 'sr-only', text);
  const ink = el('span', 'narration-script');
  ink.setAttribute('aria-hidden', 'true');
  line.replaceChildren(announcement, ink);
  if (!text || document.documentElement.dataset.motion === 'reduced') {
    ink.append(...pieces.map(letter));
    return;
  }
  let elapsed = 0;
  // Keep punctuation with the word when an ink change occurs in mid-token.
  let word: HTMLElement | null = null;
  let duration = 0;
  for (const piece of pieces) {
    for (const token of piece.text.match(/\S+|\s+/gu) ?? []) {
      if (!token.trim()) {
        ink.append(token);
        const pauseMs = token.includes('\n\n') ? 30 : 4;
        elapsed += duration + pauseMs;
        word = null;
        duration = 0;
        continue;
      }
      if (!word) {
        word = el('span', 'narration-word');
        word.style.setProperty('--ink-delay', elapsed + 'ms');
        word.append(el('span', 'narration-strokes'));
        ink.append(word);
      }
      word.firstElementChild!.append(letter({ ...piece, text: token }));
      duration += 5 * Array.from(token).length;
      word.style.setProperty('--ink-duration', duration + 'ms');
    }
  }
  line.onclick = () => {
    ink.classList.add('is-written');
    line.onclick = null;
  };
}
