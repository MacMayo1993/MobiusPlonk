import './lab.css';
import {
  describeVariant,
  formatLook,
  parseLook,
  PLAIN,
  SUGGESTED,
  TECHNIQUES,
  TECHNIQUE_IDS,
  variantsOf,
  type Look,
  type Technique,
} from './catalogue.ts';
import { createLooks, type Looks, type LooksOptions } from './looks.ts';

/**
 * `?lab` (or a build made with `VITE_LAB=1`): try the designs on the real board while playing.
 * Loaded only then, so the shipped game carries none of this.
 */
const KEY = 'plonk-lab/look';

function stored(): Look {
  const asked = new URLSearchParams(window.location.search).get('look');
  if (asked !== null) return parseLook(asked);
  try {
    return parseLook(localStorage.getItem(KEY));
  } catch {
    return PLAIN;
  }
}

function button(label: string, name: string, press: () => void): HTMLButtonElement {
  const made = document.createElement('button');
  made.type = 'button';
  made.className = name;
  made.textContent = label;
  made.addEventListener('click', press);
  return made;
}

export function createLab(options: LooksOptions): Looks {
  const looks = createLooks(options);
  let look = stored();
  const panel = document.createElement('section');
  panel.className = 'lab';
  panel.setAttribute('aria-label', 'Look lab');
  // The board listens on the whole document: keep the panel's own taps and keys to itself.
  for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown', 'keyup', 'wheel'] as const)
    panel.addEventListener(kind, (event) => event.stopPropagation(), { passive: true });

  const body = document.createElement('div');
  body.className = 'lab-body';
  body.id = 'lab-body';
  body.hidden = true;
  const toggle = button('Looks', 'lab-toggle', () => {
    body.hidden = !body.hidden;
    toggle.setAttribute('aria-expanded', String(!body.hidden));
    toggle.textContent = body.hidden ? 'Looks' : 'Close';
  });
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', body.id);

  const rows = TECHNIQUE_IDS.map((technique) => {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = TECHNIQUES[technique].label;
    const choices = document.createElement('div');
    choices.className = 'lab-choices';
    const buttons = [null, ...variantsOf(technique)].map((id) => {
      const choice = button(id ? describeVariant(technique, id).name : 'Off', 'lab-choice', () =>
        choose({ ...look, [technique]: id } as Look, technique),
      );
      choices.append(choice);
      return { id, choice };
    });
    const note = document.createElement('p');
    const play = button('Play it', 'lab-play', () => looks.demo(technique));
    row.append(legend, play, choices, note);
    body.append(row);
    return { technique, buttons, note, play };
  });

  const tools = document.createElement('div');
  tools.className = 'lab-tools';
  const compare = button('Hold to compare', 'lab-tool', () => {});
  const hold = (off: boolean): void => looks.apply(off ? PLAIN : look);
  compare.addEventListener('pointerdown', (event) => {
    compare.setPointerCapture(event.pointerId);
    hold(true);
  });
  for (const kind of ['pointerup', 'pointercancel'] as const)
    compare.addEventListener(kind, () => hold(false));
  compare.addEventListener('keydown', (event) => {
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) hold(true);
  });
  compare.addEventListener('keyup', () => hold(false));
  compare.addEventListener('blur', () => hold(false));
  tools.append(
    compare,
    button('Suggested set', 'lab-tool', () => choose(SUGGESTED)),
    button('All off', 'lab-tool', () => choose(PLAIN)),
  );
  body.prepend(tools);
  panel.append(body, toggle);
  document.body.append(panel);

  function paint(): void {
    for (const { technique, buttons, note, play } of rows) {
      const chosen = look[technique];
      for (const { id, choice } of buttons)
        choice.setAttribute('aria-pressed', String(id === chosen));
      note.textContent = chosen ? describeVariant(technique, chosen).note : '';
      note.hidden = play.hidden = !chosen;
    }
  }
  function choose(next: Look, shown?: Technique): void {
    look = next;
    looks.apply(look);
    paint();
    try {
      localStorage.setItem(KEY, formatLook(look));
    } catch {
      // The choice still holds until the page closes.
    }
    if (shown && look[shown]) looks.demo(shown);
  }

  looks.apply(look);
  paint();
  // Build the hidden effects' shaders now, not at the first landing.
  void options.stage.warmShaders();
  return looks;
}
