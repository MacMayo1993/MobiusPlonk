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
): HTMLElement {
  const body = el('div', 'modal-body card-forge');
  const select = el('select');
  select.setAttribute('aria-label', 'Choose an owned card');
  const wallet = el('p', 'forge-wallet');
  const art = el('div', 'forge-art');
  const grade = el('strong');
  const base = el('p');
  const preview = el('p');
  const cap = el('p');
  const status = el('span');
  status.setAttribute('role', 'status');
  const money = (n: number) => (mint ? `${n.toLocaleString('en-US')} brass` : `$${n}`);
  let selected: UpgradeChoice | undefined;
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
    wallet.textContent = `${money(funds)} available`;
    purchase.disabled = true;
    if (!selected) {
      grade.textContent = 'No cards to upgrade';
      return;
    }
    const { ability, rank } = selected;
    const [step, finish] = upgradeText(ability, rank);
    art.replaceChildren(itemArt(ability));
    grade.textContent = rank === PLONK_RANK ? 'PLONKed' : `Level ${rank} / ${PLONK_RANK - 1}`;
    base.textContent = ABILITIES[ability].summary;
    preview.hidden = !step;
    preview.textContent = step ? `Next upgrade · ${step}` : '';
    cap.textContent = 'PLONK · ' + finish;
    const price = costs[rank];
    purchase.textContent =
      price === undefined
        ? 'Fully upgraded'
        : `${rank + 1 === PLONK_RANK ? 'PLONK card' : 'Upgrade'} · ${money(price)}`;
    purchase.disabled = price === undefined || funds < price;
  };
  select.onchange = () => {
    status.textContent = '';
    draw();
  };
  body.append(wallet, select, art, grade, base, preview, cap, purchase, status);
  draw();
  return body;
}
