# SEKIHARA WATCH

関原大輔・投資予測検証プロジェクト

「発言は記録され、株価は嘘をつかない。」

公開された発言（YouTube / X 等）と実際の株価推移を時系列で照合し、投資予測の的中率・買い／売り判断・強気／弱気の転換・過去発言との整合性・修正説明の有無を、客観的データで検証する静的 Web アプリです。批判ありきではなく、発言と株価というデータを基準に評価します。人物への侮辱・人格攻撃・根拠のない断定は行いません。

初期対象：キオクシアホールディングス（東証 285A）。将来、半導体関連・日経平均・NASDAQ 等へ拡張できるよう、データは ticker 単位で設計しています。

## 構成

- `index.html` — 単一ページアプリ（ダークテーマ、スマホ対応、外部 CDN ライブラリなし、Canvas でチャート描画）
- `js/logic.mjs` — アプリとテストで共有する純粋ロジック（統計、騰落率計算、キーワード分類、矛盾・転換候補検出）
- `data/statements.json` — 確認済み発言データ（初期状態は空＋サンプル1件）
- `data/prices.json` — 株価データ（`scripts/fetch_prices.py` が生成）
- `data/candidates.json` — 自動収集の候補（未確認。検証済み発言としては公開しない）
- `scripts/fetch_prices.py` / `scripts/fetch_youtube.py` — Python 標準ライブラリのみ
- `.github/workflows/pages.yml` — GitHub Pages デプロイ
- `.github/workflows/update-prices.yml` — 平日 16:30 JST に株価・候補を更新してコミット

## 監査ルール（10項目）

1. 発言原文を保存する。
2. 元動画・投稿への URL を保存する。
3. 発言日を記録する。
4. 株価の取得元と取得日時を保存する。
5. AI による推定と確認済み事実を区別する（原文と AI 要約は別欄）。
6. 発言内容を勝手に改変しない。
7. 判定不能を無理に的中・不的中に分類しない。的中率は判定可能な予測だけを分母にする。
8. データ訂正時は変更履歴を残す。
9. 配当・株式分割等の調整有無を明示する（`prices.json` の `adjusted` 欄）。
10. 評価ルールを公開し、後から都合よく変更しない。

追加原則：発言の正確な文言を確認できない場合は、引用符を付けて本人の直接発言として掲載しない。予測期間が明示されていない発言は、的中／不的中を断定せず、参考指標として +1／+5／+20 営業日の騰落率を表示する。「過去の発言に触れていない」ことと「意図的に隠した」ことは同一視せず、本人の心理・意図は断定しない。

### サンプルデータについて

`statements.json` には表示確認用のサンプルが1件入っています（`"sample": true`、検証状況「サンプル（実データではない）」）。UI では黄色破線で視覚的に区別し、すべての統計・検出から除外します。実データを登録し始めたら削除して構いません。

## 発言の追加方法

### A. 画面から（手動登録）
サイト下部の「手動登録（管理）」フォームから登録します。原文を入力するとキーワードによる分類候補（強気／弱気、買い／損切り／警戒 等）が提示され、修正して保存できます。データはブラウザの localStorage に保存され、編集・削除・変更履歴表示・JSON エクスポート／インポートに対応します。

### B. JSON を直接編集
`data/statements.json` の `statements` 配列に、スキーマ（id, date, media, url, timestamp, quote_original, summary_ai, ticker, ticker_name, sentiment, action, horizon, price_target, rationale, verification_status, mentions_past, correction_type, sample, history）に従って追加し、コミットしてください。**原文・日付・URL を原文ソースで確認できたものだけ**を登録してください。

## 自動化とその限界

- 株価：GitHub Actions が平日 16:30 JST に Yahoo Finance chart API（285A.T）から取得し `data/prices.json` を更新します。取得に失敗してもサイトは「データ未取得」と表示して動作を続けます。
- YouTube：チャンネルの RSS（`feeds/videos.xml`）を確認し、タイトルに「キオクシア」を含む新着を `data/candidates.json` に `status: 未確認` の候補として追加します。**候補は自動では検証済み発言になりません。** 利用にはリポジトリ変数 `YOUTUBE_CHANNEL_ID` の設定が必要です（Settings → Secrets and variables → Actions → Variables）。字幕の自動取得・発言抽出は未実装です（下記）。
- X：公式 API の制限・費用のため自動取得は行わず、手動登録のみ対応します。ログイン情報の不正取得やスクレイピング制限の回避は行いません。

## 未実装・省略した機能（理由と代替手段）

| 機能 | 理由 | 代替手段 |
|---|---|---|
| YouTube 字幕の自動取得・発言抽出 | 字幕取得は非公式手法に依存し安定しないため | RSS で候補化し、原文は手動登録 |
| X の自動取得 | API 制限・有料化 | 手動登録（URL・原文コピー） |
| 外部 AI API による要約・分類 | ブラウザに API キーを露出させない方針／コスト | ルールベース分類候補＋手動修正。AI 要約欄は手入力 |
| サーバー側 DB・ログイン付き管理画面 | 初期段階はサーバーなし構成を優先 | localStorage＋JSON エクスポート。恒久保存は `statements.json` へのコミット |
| 的中／不的中の自動判定 | 予測期間が明示されない発言が多く、自動断定は監査ルール違反になるため | 参考指標（+1/+5/+20営業日）を表示し、判定は `verification_status`／`judged_result` を手動で付ける |

## ローカル開発

```bash
cd sekihara-watch
python3 -m http.server 8000
# http://localhost:8000 を開く
```

ES Modules（`js/logic.mjs`）を使うため、`file://` で直接開くとブラウザによっては読み込めません。上記のローカルサーバー経由で開いてください（チャート描画自体は Canvas のみで外部ライブラリ不要です）。

## テスト

```bash
node tests/run_tests.mjs
```

騰落率計算（営業日ベース、休場日の扱い）、キーワード分類、矛盾検出（強気→弱気の反転検出、曖昧な場合は「判定不能」）、統計（サンプル除外、的中率の分母）を検証します。

株価スクリプト単体：

```bash
python3 scripts/fetch_prices.py
python3 scripts/fetch_youtube.py   # YOUTUBE_CHANNEL_ID 未設定時はスキップして正常終了
```

## 公開（GitHub Pages）

リポジトリの Settings → Pages で Build and deployment の Source を「GitHub Actions」にすると、`pages.yml` が main への push で自動デプロイします。
