import { ABILITIES, PLONK_RANK, upgradeText, type UpgradeTarget } from '../core/index.ts';
import { button, el } from './dom.ts';
import { itemArt } from './workshopArt.ts';

export interface UpgradeChoice extends UpgradeTarget {
  readonly location: string;
}
export interface ForgeView {
  readonly choices: UpgradeChoice[];
  readonly funds: number;
}

export function cardUpgrades(
  read: () => ForgeView,
  costs: readonly number[],
  mint: boolean,
  buy: (item: UpgradeChoice) => boolean,
): { body: HTMLElement; updateFunds(funds: number): void } {
  const body = el('div', 'modal-body card-forge');
  const select = el('select');
  select.setAttribute('aria-label', mint ? 'Choose an installed Mint peg' : 'Choose a run card');
  const wallet = el('p', 'forge-wallet');
  const art = el('div', 'forge-art');
  const grade = el('strong');
  const base = el('p', 'item-description');
  const preview = el('p', 'item-description');
  const cap = el('p', 'item-description');
  const status = el('span');
  status.setAttribute('role', 'status');
  const money = (n: number) => (mint ? `${n.toLocaleString('en-US')} brass` : `$${n}`);
  let selected: UpgradeChoice | undefined;
  const updateFunds = (funds: number) => {
    wallet.textContent = `${money(funds)} available`;
    const price = selected && costs[selected.rank];
    purchase.disabled = price === undefined || funds < price;
  };
  const purchase = button('Upgrade', 'btn btn-primary', () => {
    if (!selected) return;
    const ok = buy(selected);
    draw();
    status.textContent = ok ? 'Upgrade applied.' : 'Check the current card and balance.';
  });
  const draw = () => {
    const { choices, funds } = read();
    const index = Math.max(0, select.selectedIndex);
    select.replaceChildren(
      ...choices.map((c) => el('option', '', `${ABILITIES[c.ability].name} · ${c.location}`)),
    );
    select.selectedIndex = Math.min(index, choices.length - 1);
    selected = choices[select.selectedIndex];
    updateFunds(funds);
    if (!selected) {
      grade.textContent = mint ? 'Install a peg to upgrade it.' : 'No cards to upgrade.';
      art.replaceChildren();
      base.textContent = preview.textContent = cap.textContent = '';
      purchase.hidden = true;
      return;
    }
    purchase.hidden = false;
    const { ability, rank } = selected;
    const [step, finish] = upgradeText(ability, rank);
    art.replaceChildren(itemArt(ability));
    grade.textContent = rank === PLONK_RANK ? 'PLONKed' : rank === 0 ? 'Base peg' : `Level ${rank}`;
    base.textContent = ABILITIES[ability].summary;
    preview.hidden = !step;
    preview.textContent = step ? `Next upgrade · ${step}` : '';
    cap.textContent = 'PLONK · ' + finish;
    const price = costs[rank];
    purchase.textContent =
      price === undefined
        ? 'Fully upgraded'
        : `${rank + 1 === PLONK_RANK ? 'PLONK card' : 'Upgrade'} · ${money(price)}`;
  };
  select.onchange = () => {
    status.textContent = '';
    draw();
  };
  body.append(wallet, select, art, grade, base, preview, cap, purchase, status);
  draw();
  return { body, updateFunds };
}
