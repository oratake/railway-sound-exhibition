# 鉄道音展示

反転フラップ式表示と写真・音声を組み合わせ、演目を巡回再生する展示アプリです。

## 準備と起動

Node.js 18以上を用意し、次を実行します。

```sh
npm ci
npm run migrate
mkdir -p dist/media
```

写真・音声を `dist/media/` に配置し、`npm run manage -- add` で演目を登録します。

```sh
npm run start
```

同じPCでは `http://localhost:3000/` を開きます。会場内の別PCからは配信PCのLANアドレスを開いてください。オフラインで使う場合は、事前に `npm ci` を済ませます。

Linuxの会場用Chromiumでは、次のように起動すると、来場者の操作なしに音声を再生できます。

```sh
chromium --user-data-dir="$HOME/.config/railway-exhibition-chromium" \
  --kiosk --autoplay-policy=no-user-gesture-required http://localhost:3000/
```

## データベースの管理

展示データは SQLite（`db/exhibition.sqlite`）で管理します。詳細は [docs/database.md](docs/database.md) を参照してください。

```sh
npm run manage -- list                          # 演目一覧
npm run manage -- add --id 05 --platform 5 ...  # 演目追加
npm run manage -- remove 05                     # 演目削除
npm run manage -- set --key audioStartDelay --value 1.5  # 設定変更
```

設定を変更したらブラウザーを再読み込みしてください。

### 全体の再生・表示設定

| 項目 | 指定できる値と意味 |
| --- | --- |
| `playbackOrder` | `random` または `sequential`。`random` は演目をシャッフルして一巡し、次の周回で再びシャッフルします。周回の境目で同じ演目が連続しないよう調整します。`sequential` は設定ファイルの記載順です。省略時も `random` として動作します。 |
| `audioStartDelay` | 表示の切り替え後、音声再生を始めるまでの秒数。 |
| `playbackEndDelay.min` / `.max` | 最後のリピート再生が終わってから次の演目へ進むまでの待機秒数。この範囲からランダムに選びます。 |
| `flap.duration` | フラップが1回めくれる時間（秒）。 |
| `imageTransitionDelay` | フラップが切り替わってから画像の切り替えを始めるまでの秒数。 |
| `contentTransition` | 画像の切り替えにかける秒数。 |
| `audio.soundVolume` | 音量。`0` が無音、`1` が最大です。 |
| `audio.repeatCount` | 各演目の音声を再生する回数。通常は `2`。操作パネルから変更した場合、その時点で再生中の演目には反映せず、次に読み込む演目から適用します。 |

### `exhibits`：各演目

| 項目 | 内容 |
| --- | --- |
| `id` | 演目の識別子。`"01"` のように引用符で囲むと先頭のゼロを保持できます。 |
| `platform` | 番線の数字。`0`〜`99` の1〜2桁を指定します。 |
| `vehicle` | 「車両/路線」のフラップに表示する文字。 |
| `route` | 「区間」のフラップに表示する文字。途中に `<br>` を入れるとそこで改行します。 |
| `soundLabel` | 「音」のフラップに表示する文字。 |
| `image` | 写真のパス。`dist/` を起点に `media/写真名.jpg` と書きます。 |
| `sound` | 音声のパス。`dist/` を起点に `media/音声名.mp3` と書きます。 |
| `marquee` | 下部の「お知らせ News」に表示する文章の設定。 |

### `marquee`：お知らせ

| 項目 | 指定できる値と意味 |
| --- | --- |
| `type` | `sequential` または `random`。複数の `texts` を使うとき、`sequential` は記載順に切り替え、`random` は切り替えるたびにランダムに選びます。`random` では同じ文章が続くこともあります。省略時やそれ以外の値では記載順になります。 |
| `texts` | お知らせの配列。1件だけでも指定できます。 |
| `text` | 表示する文章。 |
| `color` | `orange`、`green`、`white`。省略時は白です。 |
| `mode` | `marquee` を指定すると右から左へ流れます。省略すると静止表示です。 |
| `blink` | `true` でのお知らせの表示全体が点滅します。省略または `false` で点滅しません。 |

`marquee.type` は**一つの演目内でお知らせが複数ある場合の表示順**です。演目そのものの再生順は `playbackOrder` で指定します。

## 再生時の動作

音源は次の演目へ移る直前に読み込みを確認します。読み込めない音源はスキップして次を探します。再生できる音源が一つもなければ、画面にエラーを表示して停止します。

画面をクリックすると右下に操作パネルが開きます。Spaceは停止・再開、P / 左矢印は前の演目、N / 右矢印は次の演目、Rは再シャッフルです。

## 公開リポジトリについて

公開用リポジトリには写真・音声、`db/exhibition.sqlite*`、`exhibition.yaml` を含めません。これらは `.gitignore` で除外します。

一度でも素材をコミットしたリポジトリでは、ファイルを削除しても過去のGit履歴から取得できます。公開時は素材入りの履歴を引き継がない新規リポジトリを使用してください。
