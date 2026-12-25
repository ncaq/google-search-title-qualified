import { ResizableSemaphore } from "./concurrency";
import {
  defaultFetchConcurrency,
  loadFetchConcurrency,
  onFetchConcurrencyChanged,
} from "./settings";

/** ユーザが設定した並列問い合わせ数に追従するセマフォ。 */
export interface FetchSemaphore {
  /** 同時実行数の上限を守りながらタスクを実行します。 */
  run<T>(task: () => Promise<T>): Promise<T>;
}

/**
 * ユーザが設定した並列問い合わせ数に追従するセマフォを作ります。
 * 設定の変更は作り直しなしで即座に反映されます。
 *
 * 設定変更のリスナーを同期的に登録するので、モジュールのトップレベルから呼び出してください。
 *
 * @param multiplier - 設定値に掛ける倍率。上限は設定値にこれを掛けた値になります。
 */
export function newFetchSemaphore(multiplier: number): FetchSemaphore {
  const semaphore = new ResizableSemaphore(
    defaultFetchConcurrency * multiplier,
  );
  // 初期読み込みの完了より先に変更通知が来た場合に、
  // 古い読み込み結果で新しい値を上書きしないようにするための印です。
  let changed = false;
  onFetchConcurrencyChanged((value) => {
    changed = true;
    semaphore.setLimit(value * multiplier);
  });
  // 設定を読み終わる前に既定値で実行を始めてしまうと、
  // 既定値より低く設定している環境でも起動直後だけ既定値の並列数で問い合わせてしまうので、
  // タスクの実行は初期読み込みの完了を待ちます。
  const ready = loadFetchConcurrency().then(
    (value) => {
      if (!changed) {
        semaphore.setLimit(value * multiplier);
      }
    },
    (err: unknown) => {
      // 設定を読めなくてもタイトルの取得は続けたいので、既定値のまま進めます。
      // eslint-disable-next-line no-console
      console.error("newFetchSemaphore: failed to load settings.", err);
    },
  );
  return {
    async run(task) {
      await ready;
      return semaphore.run(task);
    },
  };
}
