import { extractTitle } from "./extract-title";
import { fetchPage } from "./fetch-page";
import { classifyHttpStatus } from "./http-status";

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
      // タイトルに追記しないステータスの場合、
      // ボット判定のページなどの本来のページと関係ないタイトルを取得しても使い道がないので本文を読みません。
      if (classifyHttpStatus(status) === "other") {
        return { title: undefined, status };
      }
    }
    return { title: await getResponseTitle(response, url), status };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("getHtmlTitle error", err, url);
    return { title: undefined, status: undefined };
  }
}

/**
 * レスポンスの本文からタイトルを取得します。
 * 本文の解析に失敗してもステータスコードは呼び出し元に返したいので、
 * 例外は投げずに`undefined`を返します。
 */
async function getResponseTitle(
  response: Response,
  url: string,
): Promise<string | undefined> {
  try {
    const title = await extractTitle(response);
    if (title == null) {
      // eslint-disable-next-line no-console
      console.warn(`extractTitle returned undefined. url: ${url}`);
      return undefined;
    }
    return cleanTitle(title);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("getResponseTitle error", err, url);
    return undefined;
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
