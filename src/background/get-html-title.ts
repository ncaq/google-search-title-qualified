import { extractTitle } from "./extract-title";
import { fetchPage } from "./fetch-page";
import {
  failureFromError,
  isRetryableStatus,
  permanentFailure,
  type TitleResult,
} from "./title-result";

/** URLからHTMLを取得解析してタイトルを取得します */
export async function getHtmlTitle(url: string): Promise<TitleResult> {
  // 不正なURLに対して`fetch`が投げる`TypeError`をネットワークエラーと混同しないように、先に検査します。
  if (!URL.canParse(url)) {
    // eslint-disable-next-line no-console
    console.warn(`getHtmlTitle: url is invalid. url: ${url}`);
    return permanentFailure;
  }
  try {
    const response = await fetchPage(url);
    if (!response.ok) {
      // eslint-disable-next-line no-console
      console.warn(
        `${url}: response is not ok. Status: ${response.status.toString()}, StatusText: ${JSON.stringify(response.statusText)}`,
      );
      return { type: "failure", retryable: isRetryableStatus(response.status) };
    }
    const title = await extractTitle(response);
    if (title == null) {
      // eslint-disable-next-line no-console
      console.warn(`extractTitle returned undefined. url: ${url}`);
      return permanentFailure;
    }
    return { type: "title", title: cleanTitle(title) };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("getHtmlTitle error", err, url);
    return failureFromError(err);
  }
}

/**
 * titleソースコード周囲にある空白を除去。
 * 改行は論理的な分割かもしれないし、
 * HTMLソースの幅の問題かもしれないので、
 * 空白に変換します。
 */
function cleanTitle(title: string): string {
  return title.trim().replaceAll(/\n+/g, " ");
}
