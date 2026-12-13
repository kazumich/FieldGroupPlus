/**
 * FieldGroupPlus: カスタムフィールドグループに機能を足す管理画面用 JS（プラグインの PHP が type="module" で読み込む）。
 *
 * テンプレートは触らない。ページにあるフィールドグループ（.js-fieldgroup-sortable）を見つけて、ボタンなどを足す。
 * 3.2 のエントリー編集画面やダイアログのように後から出てくるグループも、MutationObserver で見つける。
 *
 * - 前に追加 / 後ろに追加（insert-first.ts）
 * - メディアの複数選択（media.ts。各行の「メディアを選択」とドロップエリア）
 * - CSV の読み込み・書き出し・すべての行を削除（csv-menu.ts）
 *
 * プラグインの設定「対象から外すグループ」に書いたグループには何もしない（data-fgp="off"）。
 */
import { enhanceCsv } from './csv-menu';
import { GROUP_SELECTOR, groupName, insertButton, setupAddListener, templateRow } from './group';
import { enhanceInsertFirst } from './insert-first';
import { setupMediaListeners } from './media';

declare global {
  interface Window {
    FieldGroupPlusSettings?: { exclude?: string[] };
    __fieldGroupPlus?: boolean;
  }
}

const excluded = new Set(window.FieldGroupPlusSettings?.exclude ?? []);

function enhance(group: HTMLElement) {
  if (group.dataset.fgp) return;
  const insert = insertButton(group);
  // 本体のフィールドグループとして動くもの（追加ボタンとテンプレート行がある）だけを対象にする
  if (!insert || !templateRow(group)) return;
  const name = groupName(group);
  if (name && excluded.has(name)) {
    group.dataset.fgp = 'off';
    return;
  }
  group.dataset.fgp = 'on';
  enhanceInsertFirst(group);
  enhanceCsv(group, insert, insert);
}

function scan(root: ParentNode) {
  if (root instanceof HTMLElement && root.matches(GROUP_SELECTOR)) enhance(root);
  root.querySelectorAll<HTMLElement>(GROUP_SELECTOR).forEach(enhance);
}

function setup() {
  if (window.__fieldGroupPlus) return;
  window.__fieldGroupPlus = true;
  setupAddListener();
  setupMediaListeners();
  scan(document);
  new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (node instanceof HTMLElement) scan(node);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
}

setup();
