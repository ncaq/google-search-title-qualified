/**
 * `title`要素が無い、または空のページでタイトルの代わりに使う`meta`要素のセレクタです。
 * 上にあるものほど優先します。
 * Open Graphの仕様では`property`属性ですが、`name`属性で書くサイトもあるので両方を見ます。
 * 属性値の大文字小文字の揺れは`i`フラグで吸収します。
 */
const fallbackTitleSelectors = [
  'meta[property="og:title" i]',
  'meta[name="og:title" i]',
  'meta[name="twitter:title" i]',
  'meta[property="twitter:title" i]',
] as const;

/**
 * パース済みの文書からページのタイトルを取得します。
 *
 * `title`要素を優先します。
 * `og:title`はユーザ名だけだったりサービスの説明文だったりすることがあるので、
 * `title`要素が無いか空白だけの場合のフォールバックとしてだけ使います。
 * Open Graph向けにしかサーバサイドレンダリングしていないサイトのための処理です。
 *
 * `querySelector("title")`ではなく`document.title`を使うのは、
 * 前者はインラインSVGの中にある`title`要素にも一致してしまうからです。
 */
export function queryTitleFromDocument(doc: Document): string | undefined {
  const title = doc.title;
  if (title.trim() !== "") {
    return title;
  }
  for (const selector of fallbackTitleSelectors) {
    // 先に空の`content`を持つ要素が置かれていることがあるので、最初の1件だけでなく全件を見ます。
    for (const meta of doc.querySelectorAll(selector)) {
      const content = meta.getAttribute("content");
      if (content != null && content.trim() !== "") {
        return content;
      }
    }
  }
  return undefined;
}
