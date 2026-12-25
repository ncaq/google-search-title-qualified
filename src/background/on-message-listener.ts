import { isLeft } from "fp-ts/lib/Either";
import {
  BackgroundMessage,
  BackgroundResponse,
  type TitleResult,
} from "../message";
import { getTitleCache, saveCache } from "./cache";
import { getHtmlTitle } from "./get-html-title";
import { getTwitterTitle } from "./get-twitter";
import { classifyHttpStatus } from "./http-status";

/**
 * バックグラウンド向けのメッセージかを同期的に判定し、
 * 該当する場合は非同期処理を開始してtrueを返します。
 * 該当しない場合はfalseを返して他のリスナーに委譲します。
 */
export function onMessageListener(
  message: unknown,
  sendResponse: (response: BackgroundResponse) => void,
): boolean {
  const decoded = BackgroundMessage.decode(message);
  if (isLeft(decoded)) {
    // バックグラウンド向けのメッセージではないので、他のリスナーに委譲
    return false;
  }
  // バックグラウンド向けのメッセージなので非同期処理を開始
  handleMessage(decoded.right)
    .then(sendResponse)
    .catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error("onMessageListener is error.", err);
      sendResponse(undefined);
    });
  // 非同期応答を行うことをChromeに通知
  return true;
}

/**
 * バックグラウンドメッセージを非同期で処理します。
 */
async function handleMessage(
  message: BackgroundMessage,
): Promise<BackgroundResponse> {
  const { url } = message;
  // PDFは読み込まない
  if (url.endsWith(".pdf")) {
    return undefined;
  }
  const cache = await getTitleCache(url);
  if (cache != null) {
    return cache;
  }
  const { result, cacheable } = await fetchTitle(url);
  if (cacheable) {
    // あえてPromiseの終了を待たずに非同期でキャッシュを保存します。
    saveCache(url, result).catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error("saveCache is error", err, url, result);
    });
  }
  return result;
}

/**
 * TwitterのAPIかHTMLのtitleタグからタイトルを取得して、
 * HTTPステータスコードに応じてタイトルへの追記とキャッシュの可否を決めます。
 */
async function fetchTitle(
  url: string,
): Promise<{ result: TitleResult; cacheable: boolean }> {
  // oEmbedのステータスコードはツイート自体のものではないので、Twitterの経路では追記しません。
  const twitterTitle = await getTwitterTitle(url);
  if (twitterTitle != null) {
    return { result: { title: twitterTitle }, cacheable: true };
  }
  const { title, status } = await getHtmlTitle(url);
  if (status == null) {
    return { result: { title }, cacheable: true };
  }
  switch (classifyHttpStatus(status)) {
    case "ok":
    case "other":
      return { result: { title }, cacheable: true };
    case "gone":
      return { result: { title, errorStatus: status }, cacheable: true };
    case "transient":
      // 一時的な失敗をキャッシュすると、復旧した後もエラー表示が残ってしまいます。
      return { result: { title, errorStatus: status }, cacheable: false };
  }
}
