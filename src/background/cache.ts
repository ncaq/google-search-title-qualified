import sub from "date-fns/sub";
import type { Dexie } from "dexie";
import { alarms } from "webextension-polyfill";
import { db } from "./database";

/** IndexedDBに格納するエントリ */
export interface TitleCache {
  /**
   * URLをユニークなプライマリキーにすることで変換する手間を節約。
   * ユニークキーから簡単に単一の値を取得する方法はDexieでは見つかりませんでした。
   */
  url: string;
  /**
   * 本体であるタイトルを格納。
   * 取得出来なかった場合も出来なかったことを保存。
   */
  title: string | undefined;
  /**
   * タイトルを取得出来なかった場合に、この日時以降なら取得し直して良いことを表します。
   * タイムアウトのような一時的な失敗の時だけ設定します。
   * 設定されていない失敗は、古いキャッシュとして削除されるまで取得し直しません。
   * インデックスしないのでスキーマの変更は不要です。
   */
  retryAfter?: Date;
  /**
   * 定期的にキャッシュをクリアしてサイズを節約し、
   * データをある程度最新のものに保つために、
   * 生成日を保存してインデックスしておきます。
   */
  createdAt: Date;
}

/** タイトルをキャッシュするためのテーブル。 */
const titleCacheTable = db.table("titleCache") as Dexie.Table<
  TitleCache,
  string
>;

/**
 * URLを使ってキャッシュのエントリを取得します。
 * まだ取得していないことと、取得したがタイトルが無かったことを呼び出し側が区別出来るように、
 * タイトルではなくエントリを返します。
 */
export async function getTitleCache(
  url: string,
): Promise<TitleCache | undefined> {
  return titleCacheTable.get(url);
}

/** キャッシュを保存します。 */
export async function saveCache(
  url: string,
  title: string | undefined,
  retryAfter: Date | undefined,
): Promise<string> {
  return titleCacheTable.put({
    url,
    title,
    // 値が無い時はキー自体を作らず、既存のエントリと同じ形で保存します。
    ...(retryAfter != null ? { retryAfter } : {}),
    createdAt: new Date(),
  });
}

/** 古いキャッシュを削除します。 */
async function clearOldCache(): Promise<number> {
  const now = new Date();
  // 一週間超えたものをデータ削除することにします。
  const expires = sub(now, { weeks: 1 });
  // eslint-disable-next-line no-console
  console.log("cache count: before", await titleCacheTable.count());
  const result = titleCacheTable.where("createdAt").below(expires).delete();
  // eslint-disable-next-line no-console
  console.log("cache count: after", await titleCacheTable.count());
  return result;
}

/** floating asyncでキャッシュ削除。 */
function clearOldCacheFloating(): void {
  clearOldCache().catch((err: unknown) => {
    // eslint-disable-next-line no-console
    console.error("clearOldCache is error.", err);
  });
}

/**
 * キャッシュ削除の間隔（分単位）。
 * 1日ごとにキャッシュ削除を試みます。
 */
const cacheCleanupIntervalMinutes = 24 * 60;

/** キャッシュクリーンアップ用のアラーム名 */
const CACHE_CLEANUP_ALARM = "cache-cleanup" as const;

/**
 * キャッシュ管理システムを起動する。
 * プログラムの起動時に有効になることを想定しています。
 **/
export function bootCacheManager(): void {
  // 起動時にキャッシュ削除。
  clearOldCacheFloating();
  // 1日ごとにキャッシュ削除するためのアラームを設定。
  alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === CACHE_CLEANUP_ALARM) {
      clearOldCacheFloating();
    }
  });
  alarms.create(CACHE_CLEANUP_ALARM, {
    periodInMinutes: cacheCleanupIntervalMinutes,
  });
}
