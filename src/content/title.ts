import { Sema } from "async-sema";
import { runtime } from "webextension-polyfill";
import { BackgroundResponse } from "../message";

/**
 * 求められるままネットワークコネクションを開きまくるとブラウザの動作に支障が出ることと、
 * 閉じたページのタイトルを取得し続けるのは無駄なので、
 * ページ単位で制限を設けます。
 */
const fetchSema = new Sema(3);

/**
 * 要素が表示されているかを判定します。
 * uBlacklistなどはブロックした検索結果のルート要素を`display: none`や`visibility: hidden`で隠します。
 * リンク自身の`getComputedStyle`は祖先の`display: none`を反映しないので、
 * 祖先も含めて判定する`checkVisibility`を使います。
 * `visibility`を見る指定は、
 * Firefox 122より前では`checkVisibilityCSS`という名前でしか受け付けないので、
 * 対応範囲のESRのために両方の名前で指定します。
 * `opacity`や`content-visibility`は通常の検索結果でも一時的に変わりうるので見ません。
 */
function isVisible(el: Element): boolean {
  return el.checkVisibility({
    checkVisibilityCSS: true,
    visibilityProperty: true,
  });
}

/**
 * タイトルの取得を始めたリンクです。
 * 同じリンクのタイトルを二重に取得しないために覚えます。
 */
const startedLinks = new WeakSet<Element>();

/**
 * 表示されていないのでタイトルの取得を保留しているリンクです。
 * ブロックした結果を後から表示する操作などで表示されたら取得を始めます。
 */
const pendingLinks = new Set<Element>();

/**
 * 保留しているリンクが表示されたかもしれない変化を監視します。
 * 隠す側は属性とスタイルシートの組み合わせで表示を切り替えるので、属性の変化を見ます。
 * 例えばuBlacklistのブロックした結果を表示する切り替えは、ルート要素の属性の付け外しです。
 * 検索結果ページは属性の変化が多く、表示の判定はスタイルの再計算を伴うので、
 * 変化のたびには判定せず、次の描画の直前にまとめて一度だけ判定します。
 * 判定するまでの変化は判定の結果に含まれるので、それまで監視を止めます。
 * 判定の後も保留が残っていれば`resumePendingLinks`が監視を再開します。
 */
const pendingObserver = new MutationObserver(() => {
  pendingObserver.disconnect();
  requestAnimationFrame(resumePendingLinks);
});

/**
 * 保留しているリンクがある間だけ監視します。
 * 検索結果ページは属性の変化が多いので、保留が無い時は監視を止めます。
 */
function syncPendingObserver(): void {
  if (pendingLinks.size === 0) {
    pendingObserver.disconnect();
    return;
  }
  // 同じ対象を重ねて監視しても登録は増えません。
  pendingObserver.observe(document, { attributes: true, subtree: true });
}

/**
 * 表示されていないリンクのタイトルの取得を保留します。
 */
function suspend(link: Element): void {
  // 取得を始めた後で保留する場合に、表示された時に再開出来るようにします。
  startedLinks.delete(link);
  // ページから外れたリンクは二度と表示されないので覚えません。
  if (link.isConnected) {
    pendingLinks.add(link);
  }
  syncPendingObserver();
}

/**
 * 保留しているリンクのうち、表示されたもののタイトルの取得を始めます。
 */
function resumePendingLinks(): void {
  const links = Array.from(pendingLinks);
  links
    .filter((link) => !link.isConnected)
    .forEach((link) => pendingLinks.delete(link));
  syncPendingObserver();
  replaceLinkTitles(
    links.filter((link) => link.isConnected && isVisible(link)),
  ).catch((err: unknown) => {
    // eslint-disable-next-line no-console
    console.error("resumePendingLinks is error.", err);
  });
}

/**
 * ページ内容のタイトルをセマフォの制限付きでbackgroundから取得します。
 * `try`に伴った`let`を書きたくなかったので分けました。
 * @param url - 取得対象のページのURL
 * @param link - 検索結果部分のHTML要素、取得の直前に表示を確認するために使います
 */
async function fetchBackground(
  url: string,
  link: Element,
): Promise<string | undefined> {
  await fetchSema.acquire();
  try {
    // セマフォを待っている間に隠されたリンクは取得せずに保留します。
    if (!isVisible(link)) {
      suspend(link);
      return undefined;
    }
    const newTitle: unknown = await runtime.sendMessage({
      target: "background",
      type: "getTitle",
      url,
    });
    if (!BackgroundResponse.is(newTitle)) {
      // プログラミングミスなので例外を投げます。
      throw new Error(
        `newTitle !== "string": typeof newTitle is ${typeof newTitle}, newTitle: ${JSON.stringify(
          newTitle,
        )}`,
      );
    }
    return newTitle ?? undefined;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("fetchBackground is error.", err);
    return undefined;
  } finally {
    fetchSema.release();
  }
}

/**
 * ページ内容のタイトルをbackgroundから取得して、取得出来たものにタイトルを書き換えます。
 * @param url - 取得対象のページのURL、すぐデシリアライズしてメッセージとして送るのでstring
 * @param link - 検索結果部分のHTML要素
 */
async function replace(url: string, link: Element): Promise<void> {
  // backgroundから未省略のタイトルを取得します。
  const newTitle = await fetchBackground(url, link);
  // 非対応の場合などでタイトルが帰ってこないことがあり、その場合正常に終了します。
  if (newTitle == null) {
    return;
  }
  // 該当の検索結果からタイトル部分を表示するDOMを取得します。
  const titleElement = link.querySelector(".LC20lb");
  if (titleElement == null) {
    throw new Error("titleElement is null");
  }
  if (!(titleElement instanceof HTMLElement)) {
    throw new Error("titleElement is not HTMLElement");
  }
  // 省略記号によってタイトルの長さが水増しされていることがあるので、省略記号っぽいものは除去します。
  const oldTitle = titleElement.textContent
    ? titleElement.textContent.replace("...", "")
    : "";
  if (newTitle.length < oldTitle.length) {
    // 古いタイトルの方が長い場合取得失敗の可能性が高いので、置き換えを行いません。
    return;
  }
  // リンクが異常に長いことがあります。
  // 間違えてtitleタグが閉じられてないとか、
  // HTMLじゃないものをHTMLとして認識してしまっていると言ったケースです。
  // その場合置き換えを行いません。
  // 異常な長さを検出することが目的なので日本語と英語の長さの違いなどは考慮しません。
  if (newTitle.length > 500) {
    return;
  }
  // 改行コードを反映させたいのでtextContentではなくinnerTextを使って代入する。
  titleElement.innerText = newTitle;
}

/**
 * 要素を置き換える関数を呼び出します。
 * 表示されていない要素はタイトルを取得せずに保留します。
 */
async function replaceLinkTitle(link: Element): Promise<void> {
  try {
    if (startedLinks.has(link)) {
      return;
    }
    // uBlacklistなどがブロックして隠した検索結果には、アクセスしません。
    if (!isVisible(link)) {
      suspend(link);
      return;
    }
    startedLinks.add(link);
    pendingLinks.delete(link);
    syncPendingObserver();
    const href = link.getAttribute("href");
    if (href == null) {
      throw new Error("link don't have href");
    }
    await replace(href, link);
    return;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error("replaceLinkTitle is error.", err, link);
    return undefined;
  }
}

/**
 * 複数の要素を順不同で置き換えます。
 */
export async function replaceLinkTitles(links: Element[]): Promise<void> {
  await Promise.all(links.map((link) => replaceLinkTitle(link)));
}
