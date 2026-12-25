import { extractTitle } from "./extract-title";
import { fetchPage } from "./fetch-page";

/** URLからHTMLを取得した結果。 */
export interface HtmlTitle {
  /** ページのタイトル。取得出来なかった場合は`undefined`。 */
  title: string | undefined;
  /**
   * リダイレクトを辿った後の最終的なHTTPステータスコード。
   * 通信自体が失敗して応答が得られなかった場合は`undefined`。
   */
  status: number | undefined;
}

/** URLからHTMLを取得解析してタイトルとHTTPステータスコードを取得します */
export async function getHtmlTitle(url: string): Promise<HtmlTitle> {
  try {
    const response = await fetchPage(url);
    const { status } = response;
    if (!response.ok) {
      // eslint-disable-next-line no-console
      console.warn(
        `${url}: response is not ok. Status: ${status.toString()}, StatusText: ${JSON.stringify(response.statusText)}`,
      );
      // エラーページのタイトルは`404 Not Found`やサイト名やボット判定のページのものなどで、
      // 検索結果のページの情報を持たず使い道がないので本文を読みません。
      return { title: undefined, status };
    }
    const title = await extractTitle(response);
    if (title == null) {
      // eslint-disable-next-line no-console
      console.warn(`extractTitle returned undefined. url: ${url}`);
      return { title: undefined, status };
    }
    return { title: cleanTitle(title), status };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("getHtmlTitle error", err, url);
    return { title: undefined, status: undefined };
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
