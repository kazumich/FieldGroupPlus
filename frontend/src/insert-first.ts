/**
 * 「前に追加」と「後ろに追加」。本体の「追加」（.item-insert）の表示を「後ろに追加」に変え、その前に「前に追加」を置く。
 * 「前に追加」は本体の「追加」を押したうえで、増えた行を先頭へ移す（group.ts の addRows）。
 */
import { addRows, insertButton, rows } from './group';

const setLabel = (button: HTMLElement, label: string) => {
  if (button instanceof HTMLInputElement) button.value = label;
  else button.textContent = label;
};

/** 本体のボタンと同じ見た目のボタンを作る（item-insert などの本体の印は付けない） */
export function createButton(like: HTMLElement, label: string, className: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = [...like.classList].filter((c) => !c.startsWith('item-')).concat(className).join(' ');
  button.textContent = label;
  return button;
}

export function enhanceInsertFirst(group: HTMLElement) {
  const insert = insertButton(group);
  if (!insert) return;
  setLabel(insert, '後ろに追加');
  const first = createButton(insert, '前に追加', 'fgp-insert-first');
  insert.before(first, ' ');
  first.addEventListener('click', () => {
    const [top] = rows(group);
    addRows(group, [() => {}], top ? { place: 'before', el: top } : null);
  });
}
