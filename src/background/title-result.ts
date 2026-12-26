/**
 * タイトルの取得結果。
 * 取得出来なかった理由によって再取得するべきかが変わるので、
 * `undefined`に潰さずに区別します。
 */
export type TitleResult =
  /** タイトルを取得出来ました。 */
  | { type: "title"; title: string }
  /** その取得方法の対象ではないURLでした。失敗ではありません。 */
  | { type: "notApplicable" }
  /**
   * 取得に失敗しました。
   * `retryable`は時間を置いて再取得すれば成功する見込みがあるかを表します。
   */
  | { type: "failure"; retryable: boolean };

/**
 * 時間を置いても結果が変わらないと思われる失敗。
 * 404やtitle要素が無いなど、ページの側に原因があると確認出来た時だけ使います。
 */
export const permanentFailure: TitleResult = {
  type: "failure",
  retryable: false,
};

/**
 * 時間を置けば成功するかもしれない失敗。
 * 取得中に例外が投げられた時もこちらに分類します。
 * タイムアウトやネットワークエラーの他に、
 * Offscreen Documentとの通信の失敗のような拡張機能の側の問題も例外になります。
 * 例外の種類はブラウザやバージョンによって異なり、
 * 例えばタイムアウトが`TimeoutError`ではなく`AbortError`になるブラウザがあるので、
 * 例外の種類では分類しません。
 * ページの側に原因があると確認出来ていない失敗を長期間キャッシュすると、
 * 取得出来るはずのタイトルが古いキャッシュとして削除されるまで取得出来なくなります。
 */
export const retryableFailure: TitleResult = {
  type: "failure",
  retryable: true,
};

/**
 * 再取得が可能な失敗を再取得するまでの間隔。
 * タイムアウトは1回で30秒とfetchの同時接続枠を消費するので、
 * 検索するたびに再取得するのは避けます。
 * 一方で同じ日に検索し直した時には再取得出来るように、
 * 1時間に設定します。
 */
export const retryIntervalMilliSeconds = 60 * 60 * 1000;

/**
 * HTTPステータスコードが一時的な失敗を表しているかを判定します。
 * タイムアウト、流量制限、サーバ側のエラーは時間を置けば解消する見込みがあります。
 * それ以外の404などは時間を置いても変わらないと判断します。
 */
export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (500 <= status && status < 600);
}

/**
 * 複数の取得方法の結果を1つにまとめます。
 * 先頭から順に見て最初に取得出来たタイトルを採用します。
 * どれもタイトルを取得出来なかった場合は、
 * 1つでも再取得が可能な失敗があれば再取得の余地を残します。
 */
export function mergeTitleResults(results: TitleResult[]): TitleResult {
  const found = results.find((result) => result.type === "title");
  if (found != null) {
    return found;
  }
  const failures = results.filter((result) => result.type === "failure");
  if (failures.length === 0) {
    return { type: "notApplicable" };
  }
  return failures.some((failure) => failure.retryable)
    ? retryableFailure
    : permanentFailure;
}

/**
 * 取得結果をキャッシュする時に、いつ以降に再取得するかを決めます。
 * 再取得が可能な失敗だけが期限を持ちます。
 * それ以外は古いキャッシュとして削除されるまで再取得しません。
 */
export function retryAfterOf(result: TitleResult, now: Date): Date | undefined {
  if (result.type === "failure" && result.retryable) {
    return new Date(now.getTime() + retryIntervalMilliSeconds);
  }
  return undefined;
}

/**
 * キャッシュの状態から取得し直す必要があるかを判定します。
 * エントリが存在しないことと、
 * エントリは存在するがタイトルを取得出来なかったことを区別します。
 */
export function needsFetch(
  entry: { title: string | undefined; retryAfter?: Date } | undefined,
  now: Date,
): boolean {
  // まだ一度も取得していません。
  if (entry == null) {
    return true;
  }
  // 取得に成功しています。
  if (entry.title != null) {
    return false;
  }
  // 再取得の期限を持たない失敗は、取得し直しても変わらないと判断したものです。
  if (entry.retryAfter == null) {
    return false;
  }
  return entry.retryAfter.getTime() <= now.getTime();
}
