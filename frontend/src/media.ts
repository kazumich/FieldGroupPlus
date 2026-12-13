/**
 * メディア欄を持つグループで、複数のメディアをまとめて行に入れる。
 *
 * - 各行の「メディアを選択」: 本体の 1 件だけ選べる画面の代わりに、複数選択の画面を開く
 * - 各行のドロップエリアへのドロップと「アップロード」: ファイルが 2 つ以上のときだけ、そのファイルを入れた
 *   アップロードのタブを開く（本体は全部アップロードしても先頭の 1 件しか使わないため）。1 つのときは本体のまま
 * どれも、1 件目は押した行に入れ、2 件目以降は押した行の直後に新しい行として足す。
 *
 * 押した行のメディア欄は、テンプレート行から複製した未初期化のメディア欄に入れ替えて初期化し直す
 * （本体のメディア欄は外から値を変える方法がないため）。
 * 選択画面（modal.tsx）は、初めて使うときに読み込む（読み込み直後は ACMS.i18n などがまだ無いことと、ファイルが大きいため）。
 */
import type { MediaItem } from '@ablogcms/media/types';
import { addRows, baseName, isEnabled, templateRow, type Fill } from './group';
import type { InsertRequest } from './modal';

type Filetype = InsertRequest['filetype'];

const MEDIA_FIELD = '.js-media-field';

export function setThumbnail(field: Element, media: Pick<MediaItem, 'media_thumbnail' | 'media_type'>) {
  const droparea = field.querySelector<HTMLElement>('.js-droparea');
  if (droparea) {
    droparea.dataset.thumbnail = media.media_thumbnail;
    droparea.dataset.thumbnailType = media.media_type;
  }
}

/** 新しい行の、名前が target のメディア欄に ID とサムネイルを入れる関数 */
export const fillMedia =
  (target: string, media: MediaItem): Fill =>
  (row) => {
    const input = [...row.querySelectorAll<HTMLInputElement>(`${MEDIA_FIELD} .js-value`)].find(
      (el) => baseName(el.name) === target
    );
    if (!input) return;
    input.value = String(media.media_id);
    const field = input.closest(MEDIA_FIELD);
    if (field) setThumbnail(field, media);
  };

/** 押した行のメディア欄を、テンプレート行の未初期化のメディア欄に入れ替えて、メディアを入れて初期化し直す */
function replaceField(group: HTMLElement, row: Element, field: HTMLElement, media: MediaItem) {
  const index = [...row.querySelectorAll(MEDIA_FIELD)].indexOf(field);
  const source = templateRow(group)?.querySelectorAll(MEDIA_FIELD)[index];
  const oldInput = field.querySelector<HTMLInputElement>('.js-value');
  if (!source || !oldInput) return;
  const fresh = source.cloneNode(true) as HTMLElement;
  fresh.querySelectorAll(':disabled').forEach((el) => el.removeAttribute('disabled'));
  const input = fresh.querySelector<HTMLInputElement>('.js-value');
  if (!input) return;
  input.name = oldInput.name;
  input.value = String(media.media_id);
  setThumbnail(fresh, media);
  field.replaceWith(fresh);
  // 本体のメディア欄は ACMS.Dispatch では初期化されず、field-group.add.after（と dialog.open.after）の通知で初期化される。
  // 範囲をメディア欄の親要素に絞って同じ通知を出す
  void ACMS.events.notify('field-group.add.after', { element: fresh.parentElement });
}

const filetypeOf = (field: Element): Filetype =>
  ((field.querySelector<HTMLElement>('.js-insert')?.dataset.type ??
    field.querySelector<HTMLElement>('.js-droparea')?.dataset.type) as Filetype) ?? 'all';

/** 対象のグループの行にあるメディア欄を探す */
function rowField(el: EventTarget | null) {
  const field = (el as Element | null)?.closest?.<HTMLElement>(MEDIA_FIELD);
  const row = field?.closest('.sortable-item:not(.item-template)');
  const group = row?.closest<HTMLElement>('.js-fieldgroup-sortable');
  const input = field?.querySelector<HTMLInputElement>('.js-value');
  if (!field || !row || !isEnabled(group) || !input) return null;
  return { field, row, group, target: baseName(input.name) };
}

async function openMediaInsert(req: InsertRequest, onInsert: (medias: MediaItem[]) => void) {
  const modal = await import('./modal');
  modal.openMediaInsert(req, onInsert);
}

/** 選択画面を開き、1 件目を押した行に、2 件目以降をその直後の新しい行に入れる */
function openForRow(ctx: NonNullable<ReturnType<typeof rowField>>, req: InsertRequest) {
  void openMediaInsert(req, ([first, ...rest]) => {
    replaceField(ctx.group, ctx.row, ctx.field, first);
    addRows(
      ctx.group,
      rest.map((media) => fillMedia(ctx.target, media)),
      { place: 'after', el: ctx.row }
    );
  });
}

/** 行のメディア欄の操作を、本体より先に（capture で）受け取る */
export function setupMediaListeners() {
  // 各行の「メディアを選択」
  document.addEventListener(
    'click',
    (e) => {
      const button = (e.target as Element | null)?.closest?.<HTMLElement>('.js-insert');
      const ctx = button && rowField(button);
      if (!button || !ctx) return;
      e.stopPropagation();
      e.preventDefault();
      openForRow(ctx, { filetype: (button.dataset.type as Filetype) ?? 'all' });
    },
    true
  );

  // 各行のドロップエリアに、2 つ以上のファイルをドロップしたとき
  document.addEventListener(
    'drop',
    (e) => {
      const files = e.dataTransfer?.files;
      const ctx = rowField(e.target);
      if (!ctx || !files || files.length < 2) return;
      e.stopPropagation();
      e.preventDefault();
      // 本体のドロップエリアはドラッグ中の表示のまま残るので、離れたことを知らせる
      e.target?.dispatchEvent(new DragEvent('dragleave', { bubbles: true }));
      openForRow(ctx, { filetype: filetypeOf(ctx.field), files: Array.from(files) });
    },
    true
  );

  // 各行のドロップエリアの「アップロード」で、2 つ以上のファイルを選んだとき
  document.addEventListener(
    'change',
    (e) => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'file') return;
      const ctx = rowField(input);
      if (!ctx || !input.files || input.files.length < 2) return;
      e.stopPropagation();
      const files = Array.from(input.files);
      input.value = '';
      openForRow(ctx, { filetype: filetypeOf(ctx.field), files });
    },
    true
  );
}

/** CSV で読み込んだメディア ID の詳細（サムネイル）をまとめて取る。取れなかった ID は含めない */
export async function fetchMedias(ids: number[]): Promise<Map<number, MediaItem>> {
  const { createAcmsMediaTransport } = await import('./create-transport');
  const transport = createAcmsMediaTransport();
  const found = new Map<number, MediaItem>();
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      try {
        const res = await transport.fetchMediaDetail(id);
        if (res.item) found.set(id, res.item);
      } catch {
        // 取れなかった ID は呼び出し側で数えて知らせる
      }
    })
  );
  return found;
}
