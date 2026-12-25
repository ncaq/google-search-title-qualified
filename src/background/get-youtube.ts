import * as t from "io-ts";
import { fetchPage } from "./fetch-page";

const youtubeOembed = t.type({
  title: t.string,
});

/** `youtu.be`以外でYouTubeのコンテンツを配信しているホスト名。 */
const youtubeHostnames: ReadonlySet<string> = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/**
 * YouTubeのoEmbedがタイトルを返す形式のURLかを判定します。
 * 埋め込み用のURLやチャンネルのURLはoEmbedが対応していないので対象外です。
 */
export function isYoutubeOembedTarget(url: URL): boolean {
  if (url.hostname === "youtu.be") {
    // 短縮URLはパスが動画のIDそのものです。
    return /^\/[\w-]+\/?$/.test(url.pathname);
  }
  if (!youtubeHostnames.has(url.hostname)) {
    return false;
  }
  if (url.pathname === "/watch") {
    return url.searchParams.has("v");
  }
  if (url.pathname === "/playlist") {
    return url.searchParams.has("list");
  }
  return /^\/(?:shorts|live)\/[\w-]+\/?$/.test(url.pathname);
}

/**
 * YouTubeのページを認証情報なしで直接取得すると、
 * bot確認のページにリダイレクトされてタイトルが取得できないことがあるため、
 * 専用のAPIを使ってタイトルを取得します。
 */
export async function getYoutubeTitle(
  urlString: string,
): Promise<string | undefined> {
  try {
    const url = new URL(urlString);
    // oEmbedが対応している形式のYouTubeのURLじゃない場合は`undefined`を返します。
    if (!isYoutubeOembedTarget(url)) {
      return undefined;
    }
    const oembed = new URL("https://www.youtube.com/oembed");
    oembed.searchParams.set("url", url.href);
    oembed.searchParams.set("format", "json");
    const response = await fetchPage(oembed.href);
    if (!response.ok) {
      // eslint-disable-next-line no-console
      console.warn(
        `${oembed.href}: response is not ok. Status: ${response.status.toString()}, StatusText: ${JSON.stringify(
          response.statusText,
        )}`,
      );
      return undefined;
    }
    const j: unknown = await response.json();
    if (!youtubeOembed.is(j)) {
      // eslint-disable-next-line no-console
      console.warn(
        `${oembed.href}: response is not youtubeOembed. ${JSON.stringify(j)}`,
      );
      return undefined;
    }
    return j.title;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("getYoutubeTitle error", err, urlString);
    return undefined;
  }
}
