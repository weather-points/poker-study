# ポーカー勉強PWA

テキサスホールデムの勉強と対戦ができるPWA。GitHub Pages（サブパス配信）対応、相対パス参照のみ。
ホーム画面に追加すると全画面（standalone）で起動し、service workerでオフラインでも動きます。
保存はlocalStorage（ドリル成績・レッスン完了・振り返り・対戦結果）。

## 構成
- `index.html` / `style.css` / `app.js` — UIと対戦エンジン
- `core.js` — 役判定・レンジ・オッズ・アウツ・勝率推定・判断評価・ドリル生成（ブラウザ/Node共用）
- `manifest.json` / `sw.js` / `icons/` — PWA用
- `test.js` — Node用テスト（`node test.js`）

## ローカル確認
```sh
cd ~/workspace
python3 -m http.server 8000
# ブラウザで http://localhost:8000/poker-pwa/ を開く（サブパスでも動くことの確認になる）
node ~/workspace/poker-pwa/test.js
```

## 注意
評価・推定勝率はレンジ表とポットオッズ等による簡易モデルの「目安」であり、
ソルバーの厳密なGTO解ではありません（アプリ内にも明記）。
