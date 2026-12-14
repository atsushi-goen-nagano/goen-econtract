# GOEN 電子契約書アプリ

iPadでお客様に指で署名してもらう作業契約書。署名済みPDFを税理士の共有ドライブへ自動保存し、控えをメール／LINEで渡す。

- 設計：`設計書_2026-11-01.md`　計画：`実装計画_2026-11-01.md`　元の指示書：iCloud `GOEN_電子契約書_指示書.md`
- 画面：`docs/index.html`（GitHub Pages で公開。`docs/logic.js` は `gas/Logic.gs` のコピー）
- 裏方：`gas/`（GASに貼り付け。Code.gs／Logic.gs／Template.gs／appsscript.json）
- 手順：`手順書/初回セットアップ.md`、`手順書/iPadでの使い方.md`
- テスト：`npm test`（Logic.gs）／ 画面は `http://localhost:4182/index.html?mock=1`（練習モード・GASなし）

## 本番（2026-11-14 稼働開始）
- 画面: https://atsushi-goen-nagano.github.io/goen-econtract/ （repo atsushi-goen-nagano/goen-econtract、Pages=main/docs）
- GAS: https://script.google.com/d/1gaToKiNd2PESW90Bc0Htz9_y2pMoMavnf0cOCtSIpjeJjIV3L-do-WRd/edit （アカウント goen3378@gmail.com「あ」）
- ウェブアプリ デプロイID `AKfycbxFGP1CRqhAH9dbwpJjSkbHbq2tyTECBc9Y_Q15oalNBm8Q63W_GEGFuqaiDOcPCsFW`（URLは docs/index.html の GAS_URL）
- Google Cloud プロジェクト `GOEN-Keiyakusho`（クライアントID 1018313183986-…）。同意画面は「テスト中」のまま可（テストユーザー登録）
- ひな形Doc: https://docs.google.com/document/d/1VxPGvTi4KFc2bJ95SzO8x5Rw24OJ8CcnOeZefN_g6Wk/edit （2026-11-15 recreateTemplate で作り直し。旧版は「（旧 …）」名で同フォルダ）
- 契約一覧: https://docs.google.com/spreadsheets/d/1_mPZILoFXcbBu0NjeTL3jFMm-8nNUtPpQzsZk0SWYsc/edit

## 写真アプリ連携（2026-11-15）
- 契約番号（案件番号）→ 写真アプリ `GET /api/external/cases/:case_no`（ヘッダ `x-econtract-key`）で お客様名・電話・現場住所・種類 を取得し空欄に入れる
- 合言葉は VPS `/srv/genba-photo/econtract.key`（写真アプリが初回起動時に生成）→ GAS スクリプト プロパティ `GENBA_API_KEY`。表示は 現場写真アプリ/電子契約書の鍵を表示.command

## 直すときの約束
- `gas/Logic.gs` を直したら `cp gas/Logic.gs docs/logic.js`（画面も同じ計算を使う）
- 画面（docs/）は **`python3 tools/stamp_version.py` で版番号を付けてから** `git push` で公開に反映。画面は開くたびに `docs/version.json` を見て、版が違えば自動で読み込み直す（iPad/iPhoneに古い画面が残る対策・2026-12-14）。画面のいちばん下に「版 日付-時刻」が出る
- GASは clasp で反映（貼り付け不要）:
  ```bash
  clasp --user goen3378 push -f && clasp --user goen3378 deploy -i AKfycbxFGP1CRqhAH9dbwpJjSkbHbq2tyTECBc9Y_Q15oalNBm8Q63W_GEGFuqaiDOcPCsFW -d "説明"
  ```
  ※ `clasp create` は appsscript.json を上書きするので二度と実行しない
- 文面（Template.gs）を変えたら GASエディタで `recreateTemplate` を実行（ひな形Docを作り直す）
- 契約書の文面はコードではなく Googleドキュメント「電子契約書ひな形」で直す
- `tools/`：控枠PNG・アイコン・テスト署名の生成スクリプト（pillow が必要）

## 本番の設定値（コードに書かない）
GAS スクリプト プロパティ：`OAUTH_CLIENT_ID` / `ALLOWED_EMAILS` / `ADMIN_EMAILS`（setupAll が `SHARED_DRIVE_ID` / `CONFIG_FOLDER_ID` / `TEMPLATE_DOC_ID` / `SHEET_ID` を自動保存）
