import type { TitleResult } from "../message";

/**
 * 取得したタイトルが、表示中のタイトルを置き換えるのに妥当かを判定します。
 */
function isPlausibleTitle(newTitle: string, currentTitle: string): boolean {
  // 省略記号によってタイトルの長さが水増しされていることがあるので、省略記号っぽいものは除去します。
  const oldTitle = currentTitle.replace("...", "");
  if (newTitle.length < oldTitle.length) {
    // 古いタイトルの方が長い場合取得失敗の可能性が高いので、置き換えを行いません。
    return false;
  }
  // リンクが異常に長いことがあります。
  // 間違えてtitleタグが閉じられてないとか、
  // HTMLじゃないものをHTMLとして認識してしまっていると言ったケースです。
  // その場合置き換えを行いません。
  // 異常な長さを検出することが目的なので日本語と英語の長さの違いなどは考慮しません。
  if (newTitle.length > 500) {
    return false;
  }
  return true;
}

/**
 * 表示中のタイトルと取得結果から、新しく表示するべきタイトルを決めます。
 * 書き換える必要がない場合は`undefined`を返します。
 *
 * エラーステータスコードがある場合は`タイトル [404]`のように末尾に追記します。
 * エラーページのタイトルは`404 Not Found`のように元のページの情報を持たないことが多いので、
 * 通常の取得結果と同じ基準で妥当でないと判定したものは使わず、
 * 表示中のタイトルにステータスコードだけを追記します。
 */
export function decideTitle(
  currentTitle: string,
  { title, errorStatus }: TitleResult,
): string | undefined {
  const plausibleTitle =
    title != null && isPlausibleTitle(title, currentTitle) ? title : undefined;
  if (errorStatus == null) {
    return plausibleTitle;
  }
  return `${plausibleTitle ?? currentTitle} [${errorStatus.toString()}]`;
}
