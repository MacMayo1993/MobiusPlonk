import { stampRank } from './craft.ts';
import {
  ABILITIES,
  BRASS_COSTS,
  runUpgradeCost,
  PLONK_RANK,
  upgradeText,
  type UpgradeTarget,
} from '../core/index.ts';
import { button, el } from './dom.ts';
import { itemArt } from './workshopArt.ts';

export interface UpgradeChoice extends UpgradeTarget {
  readonly location: string;
}
export interface ForgeView {
  readonly choices: UpgradeChoice[];
  readonly funds: number;
  readonly free?: boolean;
}

export function mintPegUpgrades(
  read: () => ForgeView,
  buy: (item: UpgradeChoice) => boolean,
): { body: HTMLElement; updateFunds(funds: number): void } {
  const body = el('div', 'modal-body card-forge');
  const select = el('select');
  select.setAttribute('aria-label', 'Choose an installed Mint peg');
  const wallet = el('p', 'forge-wallet');
  const art = el('div', 'forge-art');
  const grade = el('strong');
  const details = el('details', 'end-breakdown');
  const base = el('p', 'item-description');
  const preview = el('p', 'item-description');
  const cap = el('p', 'item-description');
  const status = el('span');
  status.setAttribute('role', 'status');
  const money = (n: number) => `${n.toLocaleString('en-US')} brass`;
  let selected: UpgradeChoice | undefined;
  const updateFunds = (funds: number) => {
    wallet.textContent = money(funds);
    const price = selected && BRASS_COSTS[selected.rank];
    const focused = document.activeElement === purchase;
    purchase.disabled = price === undefined || funds < price;
    if (focused && purchase.disabled) select.focus();
  };
  const purchase = button('Upgrade', 'btn btn-primary', () => {
    if (!selected) return;
    const ok = buy(selected);
    draw(ok);
    status.textContent = ok ? 'Upgrade applied.' : 'Check the current card and balance.';
  });
  const draw = (strike = false) => {
    const { choices, funds } = read();
    const index = Math.max(0, select.selectedIndex);
    select.replaceChildren(
      ...choices.map((c) => el('option', '', `${ABILITIES[c.ability].name} · ${c.location}`)),
    );
    select.selectedIndex = Math.min(index, choices.length - 1);
    selected = choices[select.selectedIndex];
    updateFunds(funds);
    if (!selected) {
      grade.textContent = 'Install a peg to upgrade it.';
      details.hidden = true;
      art.replaceChildren();
      base.textContent = preview.textContent = cap.textContent = '';
      purchase.hidden = true;
      return;
    }
    details.hidden = false;
    purchase.hidden = false;
    const { ability, rank } = selected;
    const [step, finish] = upgradeText(ability, rank);
    art.replaceChildren(itemArt(ability));
    stampRank(art, rank, strike);
    grade.textContent = rank === PLONK_RANK ? 'PLONKed' : rank === 0 ? 'Base peg' : `Level ${rank}`;
    base.textContent = ABILITIES[ability].summary;
    preview.hidden = !step;
    preview.textContent = step ? `Next · ${step}` : '';
    cap.textContent = 'PLONK · ' + finish;
    const price = BRASS_COSTS[rank];
    purchase.textContent =
      price === undefined
        ? 'Fully upgraded'
        : `${rank + 1 === PLONK_RANK ? 'PLONK card' : 'Upgrade'} · ${money(price)}`;
  };
  select.onchange = () => {
    status.textContent = '';
    draw();
  };
  details.append(el('summary', '', 'Peg effects'), base, cap);
  body.append(wallet, select, art, grade, preview, purchase, status, details);
  draw();
  return { body, updateFunds };
}

export function runUpgradeList(
  read: () => ForgeView,
  buy: (item: UpgradeTarget) => boolean,
): HTMLElement {
  const body = el('div', 'modal-body run-upgrades');
  const wallet = el('strong');
  const list = el('ul');
  list.setAttribute('aria-label', 'Installed pegs and active cards');
  const status = el('div');
  status.setAttribute('role', 'status');
  body.append(wallet, list, status);

  function draw(focusIndex?: number, strike = false): void {
    const { choices, funds, free } = read();
    wallet.textContent = free ? 'Overkill · Next upgrade free' : `$${funds} available`;
    list.replaceChildren(
      ...choices.map(({ ability, pegId, rank, location }, index) => {
        const name = ABILITIES[ability].name;
        const cost = runUpgradeCost(ability, rank);
        const price = free && cost !== undefined ? 0 : cost;
        const row = el('li');
        const info = el('div', 'run-upgrade-info');
        const rankName = (r: number) => (r === PLONK_RANK ? 'PLÖNK' : `Rank ${r}`);
        const progression =
          price === undefined ? rankName(rank) : `${rankName(rank)} → ${rankName(rank + 1)}`;
        info.append(el('strong', '', name), el('small', '', location), el('span', '', progression));
        if (price !== undefined) {
          const [gain, finish] = upgradeText(ability, rank);
          info.append(el('span', '', gain || finish));
        }
        const purchase = button(
          price === undefined ? 'Max rank' : price === 0 ? 'Free' : `$${price}`,
          'leaf-button',
          () => {
            const ok = buy({ ability, rank, ...(pegId === undefined ? {} : { pegId }) });
            draw(index, ok);
            status.textContent = ok
              ? `${name} upgraded to ${rankName(rank + 1)}.`
              : 'Check the current rank and balance.';
          },
        );
        purchase.setAttribute(
          'aria-label',
          `${name}, ${location}, ${progression}${price === undefined ? '' : `, upgrade for $${price}`}`,
        );
        purchase.disabled = price === undefined || funds < price;
        row.tabIndex = -1;
        const die = el('span', 'upgrade-plate');
        die.append(itemArt(ability));
        stampRank(die, rank, strike && focusIndex === index);
        row.append(die, info, purchase);
        return row;
      }),
    );
    if (!choices.length)
      list.append(el('li', 'run-upgrade-empty', 'No installed pegs or active cards to upgrade.'));
    if (focusIndex !== undefined) {
      const row = list.children[focusIndex] as HTMLElement | undefined;
      (row?.querySelector<HTMLElement>('button:enabled') ?? row)?.focus({ preventScroll: true });
    }
  }
  draw();
  return body;
}
