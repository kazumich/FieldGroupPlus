# Field Group Plus

> このプラグインは、a-blog cms の将来のバージョンに取り入れることを検討するためのプロトタイプとして作られています。
> 本体に取り入れられたときは、このプラグインは不要になります。本体への提案内容は [docs/core-proposal.md](docs/core-proposal.md) にまとめています。

a-blog cms の管理画面で、カスタムフィールドグループの入力を便利にするプラグインです。
**テンプレートを変える必要はありません。** プラグインを入れると、管理画面にあるフィールドグループ（`.js-fieldgroup-sortable`）に機能が付きます。

![status: prototype](https://img.shields.io/badge/status-prototype-orange)

## 機能

| 機能 | 内容 |
|---|---|
| 前に追加 / 後ろに追加 | 「追加」ボタンの表示を「後ろに追加」に変え、その前に「前に追加」を足します |
| メディアの複数選択 | 各行の「メディアを選択」で複数選ぶと、1 件目はその行に、2 件目以降はすぐ後ろの新しい行に入ります（選んだ順）。ドロップエリアに 2 つ以上のファイルを入れたときも同じです。末尾にまとめて足すときは、「後ろに追加」で足した行の「メディアを選択」を使います |
| CSV メニュー（「CSV ▾」） | CSV を読み込んで追加 / 読み込んで置き換え / 書き出し / すべての行を削除 |

行の追加は、どの機能も本体の「追加」の処理を通します。そのため、行の番号・保存順・メディア欄の初期化・件数の上限（`.item-max`）は本体と同じに扱われます。

### CSV の形式

- 1 行目は列名（フィールド名。`[]` は付けない）、2 行目以降が 1 行ずつのデータです。[appleple/cfg-csv](https://github.com/appleple/cfg-csv) と同じ形なので、cfg-csv で作った CSV も読み込めます
- 値の中のカンマ・改行・引用符に対応しています（RFC 4180）
- 文字コードは UTF-8（BOM の有無はどちらでも）と Shift_JIS を読み込めます。書き出しは BOM 付きの UTF-8 です（Excel で開けます）
- 書き出すファイル名は `<グループ名>.csv`（例: `@sample` → `sample.csv`）です
- メディア欄の列はメディア ID です。読み込むとサムネイルも表示されます。見つからない ID は入れません
- チェックボックスなど、1 つの欄に複数の値があるときは `|` で区切ります
- 読み書きしない欄: ファイルの選択、`@` や `:` を含む補助の欄（画像フィールドの `@old` など）
- 1 行の入力欄（`input type="text"`）に改行を含む値を読み込むと、改行はブラウザが取り除きます

## 設定

管理画面の「Field Group Plus」で、機能を付けたくないグループの名前を 1 行に 1 つ書けます（例: `@sample`）。
独自の JavaScript を使っているグループなどを外すときに使います。外したグループは、本体の動きのままです。

## 動作環境

- 動作を確かめたのは、a-blog cms Ver. 3.2.44 世代のローカル環境だけです
- `@ablogcms/media` 3.2.44 を同梱しています。このパッケージは保証対象外（[npm パッケージ](https://developer.a-blogcms.jp/document/javascript/npm-packages.html)）のため、ほかのバージョンで使うときは `frontend/package.json` のバージョンを CMS に合わせてビルドし直してください

## インストール

1. `extension/plugins/FieldGroupPlus` を a-blog cms の `extension/plugins/` に置く
2. 管理画面の「拡張アプリ」で Field Group Plus をインストールする

## 開発

管理画面の JS は `frontend/` で作り、ビルドして `extension/plugins/FieldGroupPlus/assets/` に出力します（出力もリポジトリに含めます）。

```bash
cd frontend
npm install
npx tsc -p .        # 型チェック
npm run build       # assets/ に出力（出力先は毎回空にしてから書き出す）
npm run analyze     # 最初に読み込む量と、チャンクごとの内訳を表示
npm run licenses    # ビルドして、同梱したパッケージのライセンス表記（THIRD_PARTY_LICENSES.md）を作り直す
```

依存パッケージを変えたときは `npm run licenses` でビルドし、`THIRD_PARTY_LICENSES.md` も一緒にコミットします。

- React は本体のもの（`ACMS.Library.*`）を使い、同梱しません。それ以外（`@ablogcms/media` など）は同梱します
- ESM で分割して出力し、メディア選択画面・HEIC 変換・PDF などの大きい部品は、使うときに初めて読み込みます（最初に読み込むのは 13 KB ほど）
- `@ablogcms/media` のバージョンは、対象の a-blog cms と同じものにそろえます

| ファイル | 役割 |
|---|---|
| `src/index.ts` | グループを見つけて機能を付ける（後から出てくるグループも `MutationObserver` で見つける） |
| `src/group.ts` | 行の追加（本体の「追加」を押して、`acmsAddCustomFieldGroup` の中で値を入れて位置を動かす）、グループ名・欄名・上限 |
| `src/insert-first.ts` | 前に追加 / 後ろに追加 |
| `src/media.ts` | メディアの複数選択・ドロップ |
| `src/modal.tsx` | 本体と同じメディア選択画面（`@ablogcms/media` の MediaInsert）。選んだ順の記録、閉じたときのチェックの解除 |
| `src/csv.ts` / `src/csv-menu.ts` | CSV の読み書きと「CSV ▾」メニュー |

## ライセンス

- このプラグインのコードは [MIT License](LICENSE) です（`extension/plugins/FieldGroupPlus/LICENSE` も同じもの）
- `assets/` には、MIT・Apache-2.0 などのライブラリと、LGPL-3.0 の [heic-to](https://github.com/hoppergee/heic-to)（HEIC 画像の変換）を同梱しています。heic-to は手を加えずに別のファイルとして同梱し、HEIC 画像を扱うときだけ読み込みます
- 同梱しているライブラリの一覧・入手先・ライセンス文は [THIRD_PARTY_LICENSES.md](extension/plugins/FieldGroupPlus/THIRD_PARTY_LICENSES.md)、LGPL-3.0 と GPL-3.0 の全文は [licenses/](extension/plugins/FieldGroupPlus/licenses/) にあります
