/**
 * 本体と同じメディア選択画面（@ablogcms/media の MediaInsert）を、複数選択のまま開く。
 * index.tsx から、ボタンを初めて押したときに読み込まれる。
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import MediaInsert from '@ablogcms/media/components/media-insert/media-insert';
import { configureMediaRuntime } from '@ablogcms/media/runtime';
import type { MediaItem } from '@ablogcms/media/types';
import { createAcmsMediaTransport } from './create-transport';

// files を渡すと、そのファイルを入れた状態でアップロードのタブを開く
export type InsertRequest = { filetype: 'image' | 'file' | 'all'; files?: File[] };
type Open = { req: InsertRequest; onInsert: (medias: MediaItem[]) => void; id: number };

let openCount = 0;

let setOpen: ((open: Open | null) => void) | null = null;

/**
 * 選んだ順の記録。MediaInsert は、チェックの付いた項目を一覧の並び順で返し、選んだ順は持っていない
 * （選択の状態は部品の中のストアにあり、外から読めない）。そこで開いている間、操作のたびに
 * 画面のチェックの状態を読み、新しく付いたものを末尾に、外れたものを取り除いて順番を記録する。
 * 一覧表示はチェックボックス（checks[] の checked）、グリッド表示はカードの selected クラスで判断する。
 */
let selectedOrder: string[] = [];

function readChecked(): string[] {
  const ids: string[] = [];
  document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[name="checks[]"]').forEach((input) => {
    const checked =
      input.type === 'checkbox'
        ? input.checked
        : !!input.parentElement?.querySelector('.acms-admin-media-grid-flame.selected');
    if (checked) ids.push(input.value.split(':').pop() ?? '');
  });
  return ids;
}

function updateOrder() {
  const current = readChecked();
  selectedOrder = selectedOrder.filter((id) => current.includes(id));
  current.forEach((id) => {
    if (!selectedOrder.includes(id)) selectedOrder.push(id);
  });
}

// 本体の処理で状態が変わってから読むため、次のタスクで読む
const scheduleUpdate = () => setTimeout(updateOrder, 0);

function trackSelection(on: boolean) {
  for (const type of ['click', 'keyup', 'change'] as const) {
    if (on) document.addEventListener(type, scheduleUpdate, true);
    else document.removeEventListener(type, scheduleUpdate, true);
  }
}

/** 選んだ順に並べ替える。記録に無いもの（アップロードした項目など）は、元の順のまま後ろに置く */
function sortBySelection(medias: MediaItem[]): MediaItem[] {
  updateOrder();
  const rank = (m: MediaItem) => {
    const i = selectedOrder.indexOf(String(m.media_id));
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...medias].sort((a, b) => rank(a) - rank(b));
}

/**
 * 付いているチェックをすべて外す。選択の状態は MediaInsert の中のストア（ページで 1 つ）にあり、
 * 「挿入」のときは本体が外すが、閉じたときは残って次に開いたときも付いたままになる。
 * ストアは外から触れないので、閉じる前に画面のチェックを押して外す（本体の toggleCheck が動く）。
 */
function clearChecks() {
  document.querySelectorAll<HTMLInputElement>('[role="dialog"] input[type="checkbox"][name="checks[]"]:checked').forEach((input) => input.click());
  document.querySelectorAll<HTMLElement>('[role="dialog"] .acms-admin-media-grid-flame.selected').forEach((card) => card.click());
}

function App({ initial }: { initial: Open }) {
  const [open, set] = useState<Open | null>(initial);
  setOpen = set;
  const close = () => {
    trackSelection(false);
    set(null);
  };
  return (
    <MediaInsert
      // 開くたびに作り直して、前回のファイルやタブを持ち越さない（チェックはストアにあるので clearChecks で外す）
      key={open?.id ?? 'closed'}
      isOpen={open !== null}
      tab={open?.req.files?.length ? 'upload' : 'select'}
      files={open?.req.files ?? []}
      filetype={open?.req.filetype ?? 'all'}
      onInsert={(medias: MediaItem[]) => {
        if (open && medias?.length) open.onInsert(sortBySelection(medias));
        close();
      }}
      onClose={() => {
        clearChecks();
        close();
      }}
    />
  );
}

export function openMediaInsert(req: InsertRequest, onInsert: Open['onInsert']) {
  const id = ++openCount;
  selectedOrder = [];
  trackSelection(true);
  if (setOpen) {
    setOpen({ req, onInsert, id });
    return;
  }
  // 本体の bootstrapMediaRuntime と同じ準備。プラグインの Slot との連携（fillStore）は省く
  configureMediaRuntime(createAcmsMediaTransport(), {});
  const container = document.createElement('div');
  document.body.appendChild(container);
  createRoot(container).render(<App initial={{ req, onInsert, id }} />);
}
