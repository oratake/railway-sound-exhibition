# データベース運用ガイド

## 概要

展示データ（演目・お知らせ・全体設定）は SQLite で管理する。DB ファイルは `db/exhibition.sqlite`（WAL モード）。

- **ライブラリ**: better-sqlite3（同期 API）
- **スキーマ管理**: `db/migrate.mjs` + `PRAGMA user_version`（ファイル型マイグレーションは使わない）
- **データ管理**: `scripts/manage.mjs` CLI / `db/seed.mjs`（YAML インポート）

## スキーマ

### exhibits（演目）

| 列 | 型 | 説明 |
|---|---|---|
| id | TEXT PK | 演目識別子（"01" など） |
| platform | INTEGER | 番線（0-99） |
| vehicle | TEXT | 車両/路線（フラップ表示） |
| route | TEXT | 区間（`<br>` で改行） |
| sound_label | TEXT | 音（フラップ表示） |
| image | TEXT NULL | 写真パス（media/xxx.jpg） |
| sound | TEXT | 音声パス（media/xxx.mp3） |
| sort_order | INTEGER | sequential 時の並び順 |

### marquee_texts（お知らせ）

| 列 | 型 | 説明 |
|---|---|---|
| id | INTEGER PK | 自動採番 |
| exhibit_id | TEXT FK | 所属演目（ON DELETE CASCADE） |
| text | TEXT | 表示する文章 |
| color | TEXT | orange / green / white（既定 white） |
| mode | TEXT NULL | 'marquee'（横スクロール）または NULL（静止） |
| blink | INTEGER | 0/1（点滅） |
| sort_order | INTEGER | 表示順 |

### settings（全体設定）

| 列 | 型 | 説明 |
|---|---|---|
| key | TEXT PK | 設定名（playbackOrder, audio, flap など） |
| value | TEXT | JSON 文字列 |

## スキーマ変更ルール

1. `db/migrate.mjs` の `target` をインクリメントし、`if (current < N)` ブロックを追記する。
2. ブロック内に ALTER TABLE / CREATE TABLE を書き、末尾で `db.pragma('user_version = N')` を設定する。
3. **ファイル型マイグレーション（migrations/ ディレクトリ等）は使わない。** 変更履歴は migrate.mjs 内のコメントで残す。
4. 破壊的変更（DROP COLUMN など）は、移行スクリプトを別途作成して手動実行する。

例（v2 で列追加する場合）:

```js
const target = 2;
if (current < 1) { /* v1: 初回作成 */ }
if (current < 2) {
  // v2: exhibits に note 列を追加
  db.exec('ALTER TABLE exhibits ADD COLUMN note TEXT;');
  db.pragma('user_version = 2');
}
```

## 運用手順

### 新規環境セットアップ

```sh
npm ci
npm run migrate          # DB スキーマ作成
npm run seed             # exhibition.yaml からデータ移行（移行期間のみ）
npm run start
```

### データ編集（CLI）

```sh
# 一覧表示
npm run manage -- list

# 演目追加
npm run manage -- add \
  --id 05 --platform 5 \
  --vehicle "JR西日本 273系" \
  --route "岡山駅<br>→出雲市駅" \
  --sound-label "車内メロディ" \
  --image media/pic5.jpg \
  --sound media/aud5.mp3 \
  --marquee-text "説明テキスト" \
  --marquee-color orange \
  --marquee-mode marquee

# 演目削除
npm run manage -- remove 05

# 全体設定変更
npm run manage -- set --key audioStartDelay --value 1.5
npm run manage -- set --key audio --value '{"soundVolume":0.8,"repeatCount":3}'

# 設定取得
npm run manage -- get --key playbackOrder
npm run manage -- get
```

### DB 再構築（破損時）

```sh
rm db/exhibition.sqlite*
npm run migrate
npm run seed             # exhibition.yaml が残っている場合
# または manage CLI で手動入力
```

## .gitignore

- `db/exhibition.sqlite`（本体）
- `db/exhibition.sqlite-shm`（WAL シェアメモリ）
- `db/exhibition.sqlite-wal`（WAL ログ）

DB ファイルはコミットしない。スキーマ定義（migrate.mjs）とシードデータ（seed.mjs + exhibition.yaml）で再生可能にする。

## /api/config のレスポンス形式

```json
{
  "playbackOrder": "random",
  "audioStartDelay": 2,
  "playbackEndDelay": {"min": 5, "max": 10},
  "flap": {"duration": 0.2},
  "imageTransitionDelay": 0,
  "contentTransition": 2,
  "audio": {"soundVolume": 1, "repeatCount": 2},
  "exhibits": [
    {
      "id": "01",
      "platform": 1,
      "vehicle": "...",
      "route": "...",
      "soundLabel": "...",
      "image": "media/pic1.jpg",
      "sound": "media/aud1.mp3",
      "marquee": {
        "type": "sequential",
        "texts": [
          {"text": "...", "color": "orange", "mode": "marquee", "blink": 0}
        ]
      }
    }
  ]
}
```

この形式は従来の `dist/api/config.json`（build で生成）と互換性があり、ブラウザ側（dist/app.js）は変更不要。
