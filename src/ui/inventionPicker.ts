import { buildPegs, cabinetById, PARTS, type RunState } from '../core/index.ts';
import { inventions, inventionSockets, type InventionPick } from '../meta/inventions.ts';
import type { MintState } from '../meta/mint.ts';
import { el, button } from './dom.ts';
import { itemArt } from './workshopArt.ts';
import type { ModalHost } from './modal.ts';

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
  const body = el('div', 'modal-body invention-picker');
  body.append(
    el(
      'p',
      '',
      delivery
        ? 'Trade your free Peg Pack for one unused Mint invention. This commits the trade and earlier workshop purchases.'
        : 'Bring one invention alongside the Mint Peg and Furnace. Only the invention you take spends a use.',
    ),
  );
  const source = el('select'),
    target = el('select');
  function field(name: string, select: HTMLSelectElement) {
    const label = el('label', '', name);
    label.append(select);
    body.append(label);
  }
  field('Mint invention', source);
  const preview = el('div', 'invention-preview');
  body.append(preview);
  field('Contract socket', target);
  const where = (id: number) => `Row ${pegs[id]!.row + 1}, peg ${pegs[id]!.col + 1}`;
  for (const p of options)
    source.add(
      new Option(
        `${PARTS[p.part].name} · ${where(p.pegId)} · rank ${p.rank ?? 0} · ${p.runsLeft === undefined ? 'permanent' : p.runsLeft + ' uses'}`,
        String(p.pegId),
      ),
    );
  return new Promise((resolve) => {
    const actions = el('div', 'modal-actions');
    const take = button(
      delivery ? 'Trade free pack' : 'Start with invention',
      'btn btn-primary',
      () => {
        const p = options[source.selectedIndex];
        if (p && target.value)
          finish({ source: p.pegId, part: p.part, target: Number(target.value) });
      },
    );
    function update() {
      const p = options[source.selectedIndex];
      target.replaceChildren();
      if (p) preview.replaceChildren(itemArt(p.part), el('p', '', PARTS[p.part].summary));
      if (p)
        for (const peg of pegs) {
          const ids = inventionSockets(cabinet, p.part, peg.id, board.placements);
          if (ids?.[0] !== peg.id) continue;
          target.add(new Option(ids.map(where).join(' + '), String(peg.id)));
        }
      if (p && [...target.options].some((o) => o.value === String(p.pegId)))
        target.value = String(p.pegId);
      take.disabled = !target.options.length;
      if (take.disabled) target.add(new Option('No compatible empty socket', ''));
    }
    source.onchange = update;
    update();
    if (!delivery) actions.append(button('Start with starter pegs', 'btn', () => finish(null)));
    actions.append(take);
    body.append(actions);
    const modal = host.open({
      title: delivery ? 'Mint delivery' : 'Choose an opening invention',
      body,
      onClose: () => resolve(undefined),
    });
    function finish(value: InventionPick | null) {
      resolve(value);
      modal.close();
    }
  });
}
