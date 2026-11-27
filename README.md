# 鉄道音展示

反転フラップ式表示と写真・音声を組み合わせ、演目を巡回再生する展示アプリです。

## 準備と起動

Node.js 18以上を用意し、次を実行します。

```sh
npm ci
cp exhibition.yaml.example exhibition.yaml
mkdir -p dist/media
```

`exhibition.yaml` を編集し、そこに指定した写真・音声を `dist/media/` に配置します。`.example` に書かれたファイル名は記入例であり、素材は同梱されていません。

```sh
npm run build
npm run start
```

同じPCでは `http://localhost:3000/` を開きます。会場内の別PCからは配信PCのLANアドレスを開いてください。オフラインで使う場合は、事前に `npm ci` を済ませます。

Linuxの会場用Chromiumでは、次のように起動すると、来場者の操作なしに音声を再生できます。

```sh
chromium --user-data-dir="$HOME/.config/railway-exhibition-chromium" \
  --kiosk --autoplay-policy=no-user-gesture-required http://localhost:3000/
```

## `exhibition.yaml` の書き方

`exhibition.yaml.example` をコピーして編集します。設定を変更したら `npm run build` を再実行し、ブラウザーを再読み込みしてください。

```yaml
playbackOrder: random
audioStartDelay: 0.4
playbackEndDelay: {min: 1, max: 2}
flap: {duration: 0.38}
imageTransitionDelay: 0.5
contentTransition: 2
audio: {soundVolume: 0.75, repeatCount: 2}

exhibits:
  - id: "01"
    platform: 1
    vehicle: サンプル車両・路線
    route: 出発地〜<br>到着地
    soundLabel: 車内チャイム
    image: media/pic1_example.jpg
    sound: media/aud1_example.mp3
    marquee:
      type: sequential
      texts:
        - text: ここに展示する音の説明を入力します。
          color: orange
          mode: marquee
```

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

`exhibits` の `-` で始まる項目が一つの演目です。演目を増やすときは同じ形の項目を追加します。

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

```yaml
marquee:
  type: sequential
  texts:
    - text: 最初のお知らせです。
      color: orange
      mode: marquee
    - text: 次のお知らせです。
      color: green
      mode: marquee
      blink: false
```

| 項目 | 指定できる値と意味 |
| --- | --- |
| `type` | `sequential` または `random`。複数の `texts` を使うとき、`sequential` は記載順に切り替え、`random` は切り替えるたびにランダムに選びます。`random` では同じ文章が続くこともあります。省略時やそれ以外の値では記載順になります。 |
| `texts` | お知らせの配列。1件だけでも指定できます。 |
| `text` | 表示する文章。長文は下の例のように `>-` で記述できます。 |
| `color` | `orange`、`green`、`white`。省略時は白です。 |
| `mode` | `marquee` を指定すると右から左へ流れます。省略すると静止表示です。 |
| `blink` | `true` でお知らせの表示全体が点滅します。省略または `false` で点滅しません。 |

長い説明文の例です。

```yaml
marquee:
  type: sequential
  texts:
    - text: >-
        この音は、出発地から目的地へ向かう列車で流れるチャイムです。
        旅の途中で見られる風景や、録音したときの思い出をここに記述できます。
      color: orange
      mode: marquee
```

`marquee.type` は**一つの演目内でお知らせが複数ある場合の表示順**です。演目そのものの再生順は `playbackOrder` で指定します。

## 再生時の動作

音源は次の演目へ移る直前に読み込みを確認します。読み込めない音源はスキップして次を探します。再生できる音源が一つもなければ、画面にエラーを表示して停止します。

画面をクリックすると右下に操作パネルが開きます。Spaceは停止・再開、P / 左矢印は前の演目、N / 右矢印は次の演目、Rは再シャッフルです。

## 公開リポジトリについて

公開用リポジトリには写真・音声、実際の `exhibition.yaml`、ビルドで生成する `dist/api/config.json` を含めません。これらは `.gitignore` で除外します。

一度でも素材をコミットしたリポジトリでは、ファイルを削除しても過去のGit履歴から取得できます。公開時は素材入りの履歴を引き継がない新規リポジトリを使用してください。
