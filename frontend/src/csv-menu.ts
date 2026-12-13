/**
 * 「CSV ▾」メニュー: CSV を読み込んで追加 / 読み込んで置き換え / 書き出し / すべての行を削除。
 *
 * 1 行目は列名（フィールド名。[] は付けない）、2 行目以降が 1 行ずつのデータ。appleple/cfg-csv と同じ形なので、
 * cfg-csv で書き出した CSV も読み込める。列はテンプレート行の欄と名前で対応させ、知らない列は無視する。
 * メディア欄の列はメディア ID。読み込むときにメディアの詳細を取り、サムネイルも表示する。
 */
import type { MediaItem } from '@ablogcms/media/types';
import { downloadCsv, parseCsv, readCsvFile } from './csv';
import { addRows, baseName, columns, groupName, remaining, removeRows, rows, valueElements, type Fill } from './group';
import { createButton } from './insert-first';
import { fetchMedias, setThumbnail } from './media';

/** 複数の値（チェックボックスなど）を 1 つのセルに入れるときの区切り */
const SEPARATOR = '|';

const elementsOf = (row: Element, name: string) => valueElements(row).filter((el) => baseName(el.name) === name);

const isMediaValue = (el: Element) => el.matches('.js-media-field .js-value');

/** 行の、名前が name の欄の値を 1 つの文字列にする */
function readValue(row: Element, name: string): string {
  const els = elementsOf(row, name);
  const values: string[] = [];
  for (const el of els) {
    if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
      if (el.checked) values.push(el.value);
    } else if (el instanceof HTMLSelectElement && el.multiple) {
      values.push(...[...el.selectedOptions].map((o) => o.value));
    } else {
      values.push(el.value);
    }
  }
  return values.join(SEPARATOR);
}

/** 行の、名前が name の欄に値を入れる */
function writeValue(row: Element, name: string, value: string, medias: Map<number, MediaItem>) {
  const els = elementsOf(row, name);
  const choice = els.some((el) => el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox'));
  const parts = choice || els.some((el) => el instanceof HTMLSelectElement && el.multiple) ? value.split(SEPARATOR) : [value];
  for (const el of els) {
    if (el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'checkbox')) {
      el.checked = parts.includes(el.value);
    } else if (el instanceof HTMLSelectElement) {
      [...el.options].forEach((o) => {
        o.selected = el.multiple ? parts.includes(o.value) : o.value === value;
      });
    } else if (isMediaValue(el)) {
      // 見つからないメディア ID は入れない（入れると本体が画像の無いプレビューを出し、保存しても使えないため）
      const media = medias.get(Number(value));
      el.value = media ? value : '';
      const field = el.closest('.js-media-field');
      if (media && field) setThumbnail(field, media);
    } else {
      el.value = value;
    }
  }
}

function exportCsv(group: HTMLElement) {
  const cols = columns(group);
  const data = rows(group).map((row) => cols.map((name) => readValue(row, name)));
  downloadCsv(`${groupName(group) ?? 'fieldgroup'}.csv`, [cols, ...data]);
}

function chooseFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
    input.click();
  });
}

async function importCsv(group: HTMLElement, mode: 'append' | 'replace') {
  const file = await chooseFile();
  if (!file) return;
  const [header, ...records] = parseCsv(await readCsvFile(file));
  if (!header) {
    window.alert('CSV にデータがありません。');
    return;
  }
  const cols = columns(group);
  const names = header.map((h) => baseName(h.trim()));
  const known = names.map((n) => (cols.includes(n) ? n : null));
  const unknown = names.filter((n, i) => n && !known[i]);
  if (!known.some(Boolean)) {
    window.alert(`CSV の列名が、このグループの欄（${cols.join('、')}）と 1 つも一致しません。`);
    return;
  }

  // メディア欄の列は ID。サムネイルを出すために詳細を取っておく
  const template = group.querySelector('.item-template');
  const mediaCols = new Set(cols.filter((n) => template && elementsOf(template, n).some(isMediaValue)));
  const mediaIds = records.flatMap((r) => r.filter((v, i) => known[i] && mediaCols.has(known[i]!) && /^\d+$/.test(v)).map(Number));
  const medias = mediaIds.length ? await fetchMedias(mediaIds) : new Map<number, MediaItem>();
  const missing = [...new Set(mediaIds)].filter((id) => !medias.has(id));

  const room = mode === 'replace' ? remaining(group) + rows(group).length : remaining(group);
  const notes = [
    unknown.length ? `このグループに無い列は読み込みません: ${unknown.join('、')}` : '',
    missing.length ? `見つからないメディア ID は入れません: ${missing.join('、')}` : '',
    records.length > room ? `このグループは あと ${room} 行までなので、${records.length - room} 行は読み込みません。` : '',
  ].filter(Boolean);
  const action =
    mode === 'replace'
      ? `「${file.name}」の ${records.length} 行で、いまの ${rows(group).length} 行を置き換えます。`
      : `「${file.name}」の ${records.length} 行を末尾に追加します。`;
  if (!window.confirm([action, ...notes].join('\n\n'))) return;

  if (mode === 'replace') removeRows(group);
  const fills: Fill[] = records.slice(0, room).map((record) => (row) => {
    known.forEach((name, i) => {
      if (name) writeValue(row, name, record[i] ?? '', medias);
    });
  });
  addRows(group, fills);
}

function deleteAll(group: HTMLElement) {
  const count = rows(group).length;
  if (!count) return;
  if (window.confirm(`このグループの ${count} 行をすべて削除しますか？\n保存する前なら、ページを読み込み直せば元に戻ります。`)) {
    removeRows(group);
  }
}

const STYLE = `
.fgp-csv{position:relative;display:inline-block}
.fgp-csv-menu{position:absolute;z-index:1000;bottom:100%;left:0;margin:0 0 4px;padding:4px 0;min-width:14em;list-style:none;background:#fff;border:1px solid rgba(0,0,0,.2);border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.15)}
.fgp-csv-menu[hidden]{display:none}
.fgp-csv-menu button{display:block;width:100%;padding:6px 12px;border:0;background:none;text-align:left;font:inherit;cursor:pointer;white-space:nowrap}
.fgp-csv-menu button:hover,.fgp-csv-menu button:focus{background:#f0f4fa}
.fgp-csv-menu .fgp-danger{color:#c9302c}
`;

let styled = false;

/** グループに「CSV ▾」メニューを足す */
export function enhanceCsv(group: HTMLElement, after: Element, like: HTMLElement) {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.appendChild(style);
    styled = true;
  }
  const wrap = document.createElement('span');
  wrap.className = 'fgp-csv';
  const toggle = createButton(like, 'CSV ▾', 'fgp-csv-toggle');
  toggle.setAttribute('aria-haspopup', 'menu');
  toggle.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('ul');
  menu.className = 'fgp-csv-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;

  const close = () => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  };
  const items: [string, () => void, string?][] = [
    ['CSV を読み込んで追加', () => void importCsv(group, 'append')],
    ['CSV を読み込んで置き換え', () => void importCsv(group, 'replace')],
    ['CSV に書き出し', () => exportCsv(group)],
    ['すべての行を削除', () => deleteAll(group), 'fgp-danger'],
  ];
  for (const [label, run, className] of items) {
    const li = document.createElement('li');
    li.setAttribute('role', 'none');
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'menuitem');
    button.textContent = label;
    if (className) button.className = className;
    button.addEventListener('click', () => {
      close();
      run();
    });
    li.appendChild(button);
    menu.appendChild(li);
  }

  toggle.addEventListener('click', () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute('aria-expanded', String(!menu.hidden));
    if (!menu.hidden) menu.querySelector('button')?.focus();
  });
  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target as Node)) close();
  });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      e.stopPropagation();
      close();
      toggle.focus();
    }
  });

  wrap.append(toggle, menu);
  after.after(' ', wrap);
}
