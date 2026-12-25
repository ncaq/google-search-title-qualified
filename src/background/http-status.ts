/**
 * HTTPステータスコードを、検索結果のタイトルへの追記とキャッシュの観点で分類したもの。
 *
 * - `ok`: 成功。追記しません。
 * - `gone`: リソースが存在しないことを示します。追記して、結果を恒常的なものとしてキャッシュします。
 * - `transient`: サーバ側の一時的な失敗です。追記しますが、すぐ直るかもしれないのでキャッシュしません。
 * - `other`: それ以外。追記しません。
 */
export type HttpStatusClass = "ok" | "gone" | "transient" | "other";

/**
 * HTTPステータスコードを分類します。
 *
 * 401や403などのその他の4xxを追記対象にしないのは、
 * この拡張機能が認証情報を送らずに取得していることへの応答であることが多く、
 * ユーザがブラウザで開いたときの状態を示さないからです。
 * 例えばボット判定をするサイトは生きていても403を返すことがあります。
 */
export function classifyHttpStatus(status: number): HttpStatusClass {
  if (200 <= status && status <= 299) {
    return "ok";
  }
  if (status === 404 || status === 410) {
    return "gone";
  }
  if (status === 408 || status === 429 || (500 <= status && status <= 599)) {
    return "transient";
  }
  return "other";
}
