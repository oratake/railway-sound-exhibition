# AGENTS.md

このリポジトリで開発を行う AI アгент向けのガイド。

## 必須：開発前に読む

- **`docs/database.md`** — データベース（SQLite）のスキーマ、マイグレーションルール、運用 CLI の使い方。DB 関連の変更はこのドキュメントと整合性を保つこと。

## プロジェクト概要

反転フラップ式表示 + 写真 + 音声で演目を巡回再生する展示用 Web アプリ。

- **フロントエンド**: `dist/` 配下の素の ES module（app.js, program.js, style.css, index.html）。ビルドツールなし。
- **バックエンド**: `server.mjs`（Express）。`/api/config` を SQLite から生成して配信、`dist/` を静的配信。
- **データ**: SQLite（`db/exhibition.sqlite`）。素材（写真・音声）は `dist/media/` に手動配置。

## 主要コマンド

```sh
npm run migrate   # DB スキーマ作成/更新
npm run seed      # exhibition.yaml からデータ移行（移行期間のみ）
npm run manage -- list   # 演目一覧
npm run start     # サーバ起動（:3000）
```

## 変更時の注意

- **スキーマ変更**: `db/migrate.mjs` に `if (current < N)` ブロックを追記。ファイル型マイグレーションは使わない。詳細は `docs/database.md`。
- **`/api/config` のレスポンス形式**: `dist/app.js` がこの形式を前提とする。形式を変更する場合は app.js も同時に変更すること。
- **素材ファイル**: `dist/media/` は git 管理外。`exhibition.yaml` も git 管理外（`.gitignore` 参照）。
- **DB ファイル**: `db/exhibition.sqlite*` は git 管理外。
