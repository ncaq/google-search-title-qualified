import { convert } from "encoding-japanese";
import { queryTitle } from "./dom-parser-client";
import { detectEncoding, type Encoding } from "./encoding";

/**
 * 本文まで読み終えたページの取得結果。
 * ネットワークを使う本文の読み取りと、使わないタイトルの解析を分けるために、
 * `Response`から必要なものだけを取り出して持ちます。
 */
export interface FetchedPage {
  /**
   * 本文。
   * 文字コードはまだ不明で、
   * `encodingJapanese`は`string`に完全になってない`Array`を要求するため、
   * `blob`で持ちます。
   */
  blob: Blob;
  /** レスポンスヘッダ。文字コードの推定に使います。 */
  headers: Headers;
  /** リダイレクトを辿ったあとの最終的なURL。 */
  url: string;
}

/**
 * ページの取得結果を受け取り、そのページのタイトルを抽出します。
 */
export async function extractTitle(
  page: FetchedPage,
): Promise<string | undefined> {
  const { blob } = page;
  const text = await blob.text();
  // エンコードを推定します。
  const encoding = await detectEncoding(page.headers, text);
  // エンコードを取得できなかったら警告を出力します。
  if (encoding == null) {
    // eslint-disable-next-line no-console
    console.warn("extractTitle: encoding is undefined, URL:", page.url);
    return undefined;
  }
  // UTF-8の場合変換は必要ありません。
  if (encoding === "UTF8") {
    return queryTitle(text);
  }
  // 他のエンコードでencoding-japaneseが対応しているものは変換を試みます。
  if (["SJIS", "EUCJP"].includes(encoding)) {
    return encodingJapaneseTitle(
      new Uint8Array(await blob.arrayBuffer()),
      encoding,
    );
  }
  // 対応していないエンコードの場合は警告を出力します。
  // eslint-disable-next-line no-console
  console.warn(`extractTitle: encoding is not supported: ${encoding}`);
  return undefined;
}

/**
 * encoding-japaneseが対応している文字コードのページのタイトルを取得します。
 */
async function encodingJapaneseTitle(
  jp: Uint8Array,
  encoding: Encoding,
): Promise<string | undefined> {
  const utf8 = convert(jp, {
    to: "UTF8",
    from: encoding,
  });
  const utf8Decoder = new TextDecoder();
  const text = utf8Decoder.decode(new Uint8Array(utf8));
  return queryTitle(text);
}
