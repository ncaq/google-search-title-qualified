import browser from "webextension-polyfill";

// 名前付きインポートだとesbuildのCommonJS相互運用がpolyfillのProxyを通さず、
// Chromeではラップされていない`chrome.storage`を掴んでしまうので、
// デフォルトインポートから取り出します。
// eslint-disable-next-line import-x/no-named-as-default-member
const { storage } = browser;

/**
 * ストレージに保存するときのキー。
 * 設定はキーごとに独立して検証と保存を行います。
 * 1つのキーの値が壊れていても他の設定を巻き込まないようにするためです。
 */
const fetchConcurrencyKey = "fetchConcurrency";

/** 並列問い合わせ数の既定値。 */
export const defaultFetchConcurrency = 3;
/** 並列問い合わせ数の最小値。0以下では1件も問い合わせできなくなります。 */
export const minFetchConcurrency = 1;
/**
 * 並列問い合わせ数の最大値。
 * 上げすぎると相手のサイトのレート制限に当たりやすくなるので、控えめな上限を設けます。
 */
export const maxFetchConcurrency = 10;

/**
 * 並列問い合わせ数の保存先。
 * ネットワークやマシンスペックに合わせて調整する値なので、
 * 他のマシンに同期される`storage.sync`ではなくマシンごとに閉じた`storage.local`に保存します。
 */
const fetchConcurrencyArea = "local";

function isValidFetchConcurrency(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    minFetchConcurrency <= value &&
    value <= maxFetchConcurrency
  );
}

/**
 * ストレージから読み出した値を並列問い合わせ数として解釈します。
 * 未設定や範囲外の値や整数でない値は既定値として扱います。
 */
export function parseFetchConcurrency(value: unknown): number {
  return isValidFetchConcurrency(value) ? value : defaultFetchConcurrency;
}

/**
 * ユーザが入力した数値を並列問い合わせ数として有効な範囲の整数に丸めます。
 * 数値として解釈できない入力は既定値にします。
 */
export function normalizeFetchConcurrency(value: number): number {
  if (Number.isNaN(value)) {
    return defaultFetchConcurrency;
  }
  return Math.min(
    maxFetchConcurrency,
    Math.max(minFetchConcurrency, Math.round(value)),
  );
}

/** 保存されている並列問い合わせ数を読み込みます。 */
export async function loadFetchConcurrency(): Promise<number> {
  const items = await storage[fetchConcurrencyArea].get(fetchConcurrencyKey);
  return parseFetchConcurrency(items[fetchConcurrencyKey]);
}

/** 並列問い合わせ数を保存します。 */
export async function saveFetchConcurrency(value: number): Promise<void> {
  if (!isValidFetchConcurrency(value)) {
    throw new RangeError(
      `saveFetchConcurrency: value is out of range: ${String(value)}`,
    );
  }
  await storage[fetchConcurrencyArea].set({ [fetchConcurrencyKey]: value });
}

/**
 * 並列問い合わせ数が変更されたときに呼び出されるリスナーを登録します。
 * 設定が削除された場合は既定値が渡されます。
 *
 * Chromeのservice workerは、
 * イベントリスナーをグローバルスコープで同期的に登録しないとイベントを受け取り損ねることがあるので、
 * モジュールのトップレベルから同期的に呼び出してください。
 */
export function onFetchConcurrencyChanged(
  listener: (value: number) => void,
): void {
  storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== fetchConcurrencyArea) {
      return;
    }
    if (!Object.hasOwn(changes, fetchConcurrencyKey)) {
      return;
    }
    listener(parseFetchConcurrency(changes[fetchConcurrencyKey].newValue));
  });
}
