import { newFetchSemaphore } from "../fetch-semaphore";

/**
 * 求められるままネットワークコネクションを開きまくるとブラウザの動作に支障が出るため、
 * セマフォである程度制限します。
 * ページを複数開いても問題ないように、
 * ページ単体の制限であるユーザの設定値の3倍まで余裕を持たせます。
 */
const fetchSemaphore = newFetchSemaphore(3);

/**
 * ネットワーク通信のタイムアウト時間。
 * やたらと時間がかかるサイトはどうせろくでもないことが多いので深追いしません。
 * 30秒に設定します。
 */
const timeoutFetchPageMilliSeconds = 30000 as const;

/**
 * ネットワーク帯域を利用する関数を明示化してまとめます。
 *
 * `fetch`の`Promise`はヘッダが届いた時点で解決し、本文の読み取りはその後に行われます。
 * `Response`をそのまま返すと本文の読み取りが並列数の制限から外れてしまうので、
 * レスポンスを消費する処理を受け取り、それが終わるまでセマフォの枠を保持します。
 *
 * @param url - 取得対象のURL
 * @param consume - レスポンスを消費する処理。本文を読まない場合は`response.body`をキャンセルしてください。
 */
export async function withFetchPage<T>(
  url: string,
  consume: (response: Response) => Promise<T>,
): Promise<T> {
  return fetchSemaphore.run(async () => {
    const response = await fetch(url, {
      // 認証情報が不用意に送られないようにします。サイトの誤動作防止の意味が強い。
      credentials: "omit",
      // タイムアウト中断コントローラ。
      signal: AbortSignal.timeout(timeoutFetchPageMilliSeconds),
    });
    return consume(response);
  });
}
