import { buildPegs, cabinetById, PARTS, type RunState } from '../core/index.ts';
import { inventions, inventionSockets, type InventionPick } from '../meta/inventions.ts';
import type { MintPlacement, MintState } from '../meta/mint.ts';
import { button, el } from './dom.ts';
import type { ModalHost } from './modal.ts';
import { pegDestinations, pegStats } from './pegDetails.ts';
import { itemArt } from './workshopArt.ts';

function inventionCard(p: MintPlacement, location: string): HTMLElement {
  const card = el('span', 'invention-card');
  const copy = el('span', 'invention-copy');
  const rank = p.rank ?? 0;
  const uses =
    p.runsLeft === undefined
      ? 'Permanent'
      : `${p.runsLeft} ${p.runsLeft === 1 ? 'use' : 'uses'} left`;
  copy.append(
    el('strong', '', PARTS[p.part].name),
    el('span', '', (rank ? 'Base effect: ' : '') + PARTS[p.part].summary),
  );
  if (rank) copy.append(el('span', 'invention-stats', pegStats(p.part, rank).join(' · ')));
  copy.append(el('small', '', `Rank ${rank} · ${uses} · Mint ${location}`));
  card.append(itemArt(p.part), copy);
  return card;
}

/** Resolves undefined on cancel, null on a starter-only launch. The Mint is read-only here. */
export function chooseInvention(
  host: ModalHost,
  mint: MintState,
  board: RunState,
  delivery: boolean,
): Promise<InventionPick | null | undefined> {
  const cabinet = cabinetById(board.cabinetId)!;
  const pegs = buildPegs(cabinet);
  const options = inventions(mint, delivery && board.mintOpening);
  const where = (id: number) => `row ${pegs[id]!.row + 1}, peg ${pegs[id]!.col + 1}`;
  const body = el('div', 'invention-picker');
  const browse = el('div', 'invention-scroll');
  const place = el('div', 'invention-scroll');
  place.tabIndex = -1;
  place.setAttribute('role', 'group');
  place.setAttribute('aria-label', 'Choose a Contract socket');
  const actions = el('div', 'modal-actions invention-actions');
  body.append(browse, place, actions);
  browse.append(
    el(
      'p',
      '',
      delivery
        ? 'Choose a Mint peg to trade for the free pack. The trade also commits earlier workshop purchases.'
        : 'Choose one Mint peg to bring alongside the stock Mint Peg and Furnace.',
    ),
  );
  if (!options.length)
    browse.append(el('p', '', 'There are no unused Mint inventions to choose from.'));

  return new Promise((resolve) => {
    const cancel = button(delivery ? 'Keep free pack' : 'Start with starter pegs', 'btn', () =>
      finish(delivery ? undefined : null),
    );
    let previewVisit = 0;
    let stopPreview: (() => void) | undefined;
    function closePreview() {
      previewVisit++;
      stopPreview?.();
      stopPreview = undefined;
    }
    function showCatalog() {
      closePreview();
      browse.hidden = false;
      place.hidden = true;
      actions.replaceChildren(cancel);
    }
    showCatalog();
    for (const p of options) {
      const card = button('', 'invention-choice', () => chooseSocket(p, card));
      card.append(inventionCard(p, where(p.pegId)));
      const row = el('div', 'invention-row');
      const tryPeg = button('Try peg', 'btn invention-try', async () => {
        closePreview();
        const visit = previewVisit;
        browse.hidden = true;
        place.hidden = false;
        place.replaceChildren(
          inventionCard(p, where(p.pegId)),
          el('p', '', 'Loading practice drop…'),
        );
        place.scrollTop = 0;
        const back = button('Back to pegs', 'btn', () => {
          showCatalog();
          tryPeg.focus();
        });
        actions.replaceChildren(
          back,
          button('Choose socket', 'btn btn-primary', () => chooseSocket(p, card)),
        );
        place.focus({ preventScroll: true });
        try {
          const { pegDemo } = await import('./pegDemo.ts');
          if (visit !== previewVisit) return;
          const demo = pegDemo(p);
          stopPreview = demo.stop;
          place.lastElementChild?.replaceWith(demo.panel);
        } catch {
          if (visit === previewVisit)
            place.lastElementChild!.textContent =
              'Could not load the practice drop. You can still choose a socket.';
        }
      });
      tryPeg.setAttribute('aria-label', 'Try ' + PARTS[p.part].name);
      row.append(card, tryPeg);
      browse.append(row);
    }
    function chooseSocket(p: MintPlacement, card: HTMLButtonElement) {
      closePreview();
      const fits = new Map<number, number[]>();
      for (const peg of pegs) {
        const sockets = inventionSockets(cabinet, p.part, peg.id, board.placements);
        if (sockets) fits.set(peg.id, sockets);
      }
      let selected = fits.get(p.pegId) ?? fits.values().next().value;
      const location = el('p', 'invention-location');
      location.setAttribute('role', 'status');
      const take = button(
        delivery ? 'Trade free pack' : 'Start with invention',
        'btn btn-primary',
        () => {
          if (selected) finish({ source: p.pegId, part: p.part, target: selected[0]! });
        },
      );
      take.disabled = !selected;
      const back = button('Choose another peg', 'btn', () => {
        showCatalog();
        card.focus();
      });
      const map = pegDestinations(pegs, [], new Set(fits.keys()), (id) => {
        selected = fits.get(id);
        showSelection();
      });
      const keys = map.querySelectorAll<HTMLButtonElement>('[data-peg-id]');
      function showSelection() {
        location.textContent = selected
          ? 'Contract ' + selected.map(where).join(' + ')
          : 'No compatible empty socket for this peg.';
        for (const key of keys)
          key.setAttribute(
            'aria-pressed',
            String(selected?.includes(Number(key.dataset.pegId)) ?? false),
          );
      }
      showSelection();
      place.replaceChildren(inventionCard(p, where(p.pegId)));
      if (selected) place.append(map);
      actions.replaceChildren(location, back, take);
      browse.hidden = true;
      place.hidden = false;
      place.scrollTop = 0;
      place.focus({ preventScroll: true });
    }
    const modal = host.open({
      title: delivery ? 'Mint delivery' : 'Choose an opening invention',
      body,
      onClose: () => {
        closePreview();
        resolve(undefined);
      },
    });
    function finish(value: InventionPick | null | undefined) {
      resolve(value);
      modal.close();
    }
  });
}
