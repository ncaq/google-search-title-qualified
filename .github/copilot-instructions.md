# For LLM Instructions

## 出力設定

日本語で応答してください。
しかしコードのコメントなどは元の言語のままにしてください。

全角記号より半角記号を優先して使ってください。
特に全角括弧は禁止。

## 開発環境

開発環境はNix Flakesで定義しています。
direnvを使っていれば自動で開発シェルに入り、
`node_modules`も`package-lock.json`からNixが用意します。
direnvを使わない場合は`nix develop`で入ります。

## 重要コマンド

### 全体の検査

CIと同じ検査をまとめて実行します。
フォーマットの検査、リント、ビルドを含みます。

```console
nix flake check
```

Nixのサンドボックスにはネットワークが無いため、
`nix flake check`でのビルドは`manifest.json.make.ts`にGoogleのドメイン一覧を取得させず、
環境変数`GOOGLE_SUPPORTED_DOMAINS_FILE`で固定の一覧を読ませています。

### Nixやワークフローなども含めたフォーマット

```console
nix fmt
```

### フォーマット

```console
yarn fix
```

### リント

```console
yarn lint
```

## ファイル

### `manifest.json`

`manifest.json`はGitリポジトリに含めていません。
gitignoreしています。

ビルドするときに、
`manifest.json.make.ts`をyarnのランナーで実行して`manifest.json`を生成しています。

なぜそうしているのかと言うと、
`content_scripts`をGoogleの検索結果ページだけで実行したいのですが、
Googleの所有するドメインをスクリプトで収集して実行場所を最新の最小限の状態にしたいからです。

まあ最近は`google.com`だけに統一されるという話があるので、
もうその必要はないのかもしれませんが、
とにかくそういう理由で`manifest.json`はプログラムで生成しています。

## 対応ブラウザのバージョン

FirefoxのサポートされているESRバージョンを最小限サポートして、
バンドラーなどの設定はそれに合わせます。

ChromeはLTS的なバージョンを使っている人がほとんどいないと思うのと、
Firefoxの最新版ならともかくFirefoxのESRに比べてChromeの最新版がJavaScriptの新機能をサポートしていないことはほとんどないので、
最新版想定であまり考慮していません。
