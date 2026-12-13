/**
 * フィールドグループ（.js-fieldgroup-sortable）を扱う共通の処理。
 *
 * 行の追加は、どの機能も本体の「追加」ボタン（.item-insert）を押して行う。本体は行を入れた直後に
 * acmsAddCustomFieldGroup を発火し、そのあと name の番号を画面の並び順で振り直し、メディア欄などを初期化する。
 * イベントの中で値を入れて位置を動かしておけば、番号・保存順・初期化はすべて本体に任せられる。
 */

export const GROUP_SELECTOR = '.js-fieldgroup-sortable';
const ROW_SELECTOR = '.sortable-item:not(.item-template)';

/** 処理済み・対象のグループに付ける印（data-fgp="on" は対象、"off" は除外） */
export const isEnabled = (group: Element | null | undefined): group is HTMLElement =>
  group instanceof HTMLElement && group.dataset.fgp === 'on';

/** グループの直下の行だけを返す（入れ子のグループの行は含めない） */
export function rows(group: Element): HTMLElement[] {
  return [...group.querySelectorAll<HTMLElement>(ROW_SELECTOR)].filter(
    (row) => row.closest(GROUP_SELECTOR) === group
  );
}

export const templateRow = (group: Element) => group.querySelector<HTMLElement>('.item-template');

/** name から番号の括弧を外した名前（test_media[3] → test_media） */
export const baseName = (name: string) => name.replace(/\[\d*\]$/, '');

/** CSV や値の読み書きの対象にする欄。ファイルの選択やボタン、@ や : を含む補助の欄（画像の @old など）は外す */
export function valueElements(row: Element): (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[] {
  return [...row.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')].filter(
    (el) =>
      el.name &&
      !/[@:]/.test(el.name) &&
      !(el instanceof HTMLInputElement && ['file', 'button', 'submit', 'reset', 'image'].includes(el.type))
  );
}

/** フォームの hidden（name="@X[]" value="欄名"）から、グループ名と欄名の一覧を作る */
function groupDefinitions(group: Element): Map<string, string[]> {
  const scope = group.closest('form') ?? document;
  const defs = new Map<string, string[]>();
  scope.querySelectorAll<HTMLInputElement>('input[type="hidden"][name^="@"][name$="[]"]').forEach((input) => {
    const name = input.name.slice(1, -2);
    defs.set(name, [...(defs.get(name) ?? []), input.value]);
  });
  return defs;
}

/** テンプレート行にある欄の名前（重複なし・並び順どおり） */
function templateNames(group: Element): string[] {
  const template = templateRow(group);
  return template ? [...new Set(valueElements(template).map((el) => baseName(el.name)))] : [];
}

/** このグループの名前（@sample の sample）。hidden の欄名とテンプレート行の欄名を突き合わせて決める */
export function groupName(group: Element): string | null {
  const names = new Set(templateNames(group));
  for (const [name, fields] of groupDefinitions(group)) {
    if (fields.length && fields.every((f) => names.has(f))) return name;
  }
  return null;
}

/** CSV の列にする欄名。グループの定義（hidden）があればその順、なければテンプレート行の順 */
export function columns(group: Element): string[] {
  const names = templateNames(group);
  const name = groupName(group);
  const defined = name ? groupDefinitions(group).get(name) : undefined;
  return defined ? defined.filter((f) => names.includes(f)) : names;
}

/** あと何行足せるか。本体は .item-max の値を上限にする（上限が無ければ Infinity） */
export function remaining(group: Element): number {
  const max = Number(group.querySelector<HTMLInputElement>('.item-max')?.value);
  return Number.isFinite(max) && max > 0 ? Math.max(0, max - rows(group).length) : Infinity;
}

export const insertButton = (group: Element) => group.querySelector<HTMLElement>('.item-insert');

/** 行を足した直後に、その行へ値を入れる関数 */
export type Fill = (row: HTMLElement) => void;
type Anchor = { place: 'after' | 'before'; el: Element } | null;

// 本体の追加処理（acmsAddCustomFieldGroup）の中で使う、いま足している行の情報
let pending: { fill: Fill; anchor: Anchor } | null = null;

/**
 * 本体の「追加」を fills の数だけ押して行を足し、それぞれに値を入れる。
 * anchor を渡すと、1 行目をその前後に置き、2 行目以降は直前に足した行の後ろに続ける（渡さなければ末尾）。
 * 上限（.item-max）を超える分は足さず、足した行数を返す。
 */
export function addRows(group: HTMLElement, fills: Fill[], anchor: Anchor = null): number {
  const insert = insertButton(group);
  if (!insert) return 0;
  const room = remaining(group);
  const list = fills.slice(0, room);
  if (list.length < fills.length) {
    const limit = `このグループは ${rows(group).length + room} 行までです。`;
    window.alert(
      list.length === 0 ? `${limit}これ以上は追加できません。` : `${limit}${fills.length - list.length} 件は追加しませんでした。`
    );
  }
  let added = 0;
  for (const fill of list) {
    pending = { fill, anchor };
    try {
      const before = rows(group).length;
      insert.click();
      if (rows(group).length > before) added += 1;
    } finally {
      anchor = pending.anchor;
      pending = null;
    }
  }
  return added;
}

/** 本体が行を足した直後（番号の振り直しと初期化の前）に、値を入れて位置を動かす */
export function setupAddListener() {
  document.addEventListener(
    'acmsAddCustomFieldGroup',
    (e) => {
      if (!pending) return;
      const item = e.target instanceof HTMLElement ? e.target : null;
      if (!item) return;
      pending.fill(item);
      const { anchor } = pending;
      if (anchor) {
        if (anchor.place === 'before') anchor.el.before(item);
        else anchor.el.after(item);
        pending.anchor = { place: 'after', el: item };
      }
    },
    true
  );
}

/** 行をまとめて消す（本体の削除は 1 行ずつ確認が出るため） */
export function removeRows(group: Element) {
  rows(group).forEach((row) => row.remove());
}
