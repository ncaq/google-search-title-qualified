import { convert } from "encoding-japanese";
import { queryTitle } from "./dom-parser-client";
import { detectEncoding, type Encoding } from "./encoding";
import { maxBodyBytes, readBodyPrefix } from "./read-body-prefix";

/**
 * ページの取得結果を受け取り、そのページのタイトルを抽出します。
 * ページの取得結果の文字コードなどはまだ不明なので、バイト列を取得できるResponseを受け取ります。
 */
export async function extractTitle(
  response: Response,
): Promise<string | undefined> {
  // 巨大なページを最後まで転送しないように、ボディは先頭の一定量だけ読み込みます。
  // `encodingJapanese`は`string`に完全になってない`Array`を要求するため、バイト列でレスポンスを消費します。
  const bytes = await readBodyPrefix(response, maxBodyBytes);
  // 文字コードの手がかりを探すために、まずはUTF-8として解釈します。
  const text = new TextDecoder().decode(bytes);
  // エンコードを推定します。
  const encoding = await detectEncoding(response.headers, text);
  // エンコードを取得できなかったら警告を出力します。
  if (encoding == null) {
    // eslint-disable-next-line no-console
    console.warn("extractTitle: encoding is undefined, URL:", response.url);
    return undefined;
  }
  // UTF-8の場合変換は必要ありません。
  if (encoding === "UTF8") {
    return queryTitle(text);
  }
  // 他のエンコードでencoding-japaneseが対応しているものは変換を試みます。
  if (["SJIS", "EUCJP"].includes(encoding)) {
    return encodingJapaneseTitle(bytes, encoding);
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
