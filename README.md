# 旅レコ 追体験サンプル

GitHub Pages 用の静的サイトです。HTML、CSS、JavaScript と JSON で構成され、ビルドは不要です。

## 公開

このフォルダの内容をリポジトリのルートに置き、GitHub の Settings → Pages でブランチとルートフォルダを選択して公開します。発表用の QR コードには公開された一覧ページの URL を使います。個別の旅は `trip.html?id=2013-10-13_kyoto` のように直接開けます。

## 旅を追加する

1. `trips/新しい旅ID/` を作り、`route.json` を置きます。
2. `trips/index.json` の配列に次のようなオブジェクトを1件追加します。IDは他の旅と重複しないようにします。

```json
{"id":"2026-12-19_walk","title":"いつもの散歩","date":"2026-12-19","author":"旅人","description":"街を歩いた記録。","path":"trips/2026-12-19_walk/route.json"}
```

3. 一覧と個別ページを開きます。HTML や JavaScript の編集は不要です。

### route.json の形式

- `points` — `t`（タイムゾーン付きISO日時）、`lat`、`lng`、`mode`（walk / train / stay）の配列。最低1点必要です。
- `postcards` — `t`、`lat`、`lng`、`place`、`text`、任意の `photo`（写真の説明文）の配列。
- `segments` — `start`、`end`、`mode`、`name`、`geometry`（緯度・経度の組の配列）。省略可能です。
- `notice` — 再現データなどの注記。必要に応じて一覧側にも補足の `notice` を指定できます。

表示時刻は日本時間です。全点を利用して位置を補間します。再生時はカードの地点で約2.5秒停止し、全カードを順に表示します。電車区間などの切り替わりでは区間全体が見えるように地図の縮尺を調整します。

## ローカル確認

このフォルダで `python -m http.server 8000` を実行し、`http://localhost:8000/` を開きます。Leaflet の CDN と OpenStreetMap の地図タイルにはインターネット接続が必要です。アクセス解析や旅データのアップロード処理はありません。

京都のデータは日記メモをもとにした架空の再現データです。
