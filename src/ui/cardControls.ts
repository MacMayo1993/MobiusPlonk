import { isExhibit } from '../core/index.ts';
import { exhibitControls } from './exhibitControls.ts';
import {
  buildPegs,
  chordEndpoints,
  PARTS,
  type Cabinet,
  type Command,
  type RunState,
  type RelicId,
} from '../core/index.ts';
import { button, el } from './dom.ts';

export function cardControls(
  id: RelicId,
  cab: Cabinet,
  run: RunState,
  apply: (command: Command) => void,
): HTMLElement | null {
  if (isExhibit(id)) return exhibitControls(id, cab, run, apply);
  if (id === 'antipodeLauncher')
    return button(
      run.launchTop ? 'Set base launch to red ↑' : 'Set base launch to blue ↓',
      'btn btn-primary',
      () => apply({ type: 'launchEnd', top: !run.launchTop }),
    );
  if (id !== 'euclidsChord') return null;
  const pegs = buildPegs(cab);
  const current = chordEndpoints(cab, pegs, run.chord);
  if (!current) return null;
  const panel = el('div', 'portal-panel');
  const label = el('p', 'card-insight', 'Pick two sockets. A and B work in both directions.');
  label.setAttribute('aria-live', 'polite');
  const grid = el('div', 'portal-grid');
  let pair = current.map((p) => p.id);
  const save = button('Use this pair', 'btn btn-primary', () => {
    if (pair.length === 2) apply({ type: 'setChord', pair: [pair[0]!, pair[1]!] });
  });
  const nodes: HTMLButtonElement[] = [];
  const render = () => {
    for (const [i, node] of nodes.entries()) {
      const slot = pair.indexOf(i);
      node.setAttribute('aria-pressed', String(slot >= 0));
      node.textContent = slot < 0 ? '·' : slot === 0 ? 'A' : 'B';
    }
    save.disabled = pair.length !== 2;
  };
  for (const [row, spec] of cab.rows.entries()) {
    const line = el('div', 'portal-row');
    for (let col = 0; col < spec.count; col++) {
      const i = nodes.length;
      const part = run.placements.find((p) => p.pegId === i);
      const name =
        'Row ' + (row + 1) + ', peg ' + (col + 1) + (part ? ', ' + PARTS[part.part].name : '');
      const node = button('', 'portal-socket', () => {
        if (pair.length === 2) pair = [];
        if (pair[0] === i) return;
        pair.push(i);
        label.textContent =
          pair.length === 1
            ? name + ' · choose the other end.'
            : 'A ↔ B · ' +
              Math.abs(pegs[pair[0]!]!.row - row) +
              ' rows apart. Tap to choose again.';
        render();
      });
      node.setAttribute('aria-label', name);
      node.title = name;
      if (part) node.classList.add('has-part');
      nodes.push(node);
      line.append(node);
    }
    grid.append(line);
  }
  render();
  panel.append(label, grid, save);
  return panel;
}
