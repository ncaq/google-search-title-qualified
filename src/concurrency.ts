/**
 * 同時実行数の上限を後から変更できるセマフォ。
 * `async-sema`の`Sema`は生成後に上限を変更できず、
 * 設定変更のたびに作り直すと古いセマフォの待ち行列が古い上限のまま流れ続けてしまうため、
 * 待ち行列を1つに保ったまま上限だけを変えられるものを用意しています。
 */
export class ResizableSemaphore {
  /** 同時実行数の上限。 */
  private limit: number;
  /** 現在実行中の数。 */
  private running = 0;
  /** 実行開始を待っているタスクを起こす関数の、先入れ先出しの待ち行列。 */
  private readonly waiting: (() => void)[] = [];

  constructor(limit: number) {
    assertValidLimit(limit);
    this.limit = limit;
  }

  /**
   * 同時実行数の上限を変更します。
   * 上げた場合は待っているタスクを即座に開始します。
   * 下げた場合は実行中のタスクを中断せず、
   * 実行中の数が新しい上限を下回るまで新しいタスクを開始しません。
   */
  setLimit(limit: number): void {
    assertValidLimit(limit);
    this.limit = limit;
    this.dispatch();
  }

  /**
   * 同時実行数の上限を守りながらタスクを実行します。
   * タスクが完了するか例外を投げるまで枠を保持します。
   */
  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await task();
    } finally {
      this.running -= 1;
      this.dispatch();
    }
  }

  private acquire(): Promise<void> {
    return new Promise((resolve) => {
      this.waiting.push(resolve);
      this.dispatch();
    });
  }

  /** 上限に空きがある限り、待ち行列の先頭から順にタスクを開始します。 */
  private dispatch(): void {
    while (this.running < this.limit) {
      const next = this.waiting.shift();
      if (next == null) {
        return;
      }
      this.running += 1;
      next();
    }
  }
}

/**
 * 上限が1以上の整数であることを保証します。
 * 0以下や`NaN`では1つも実行できず永久に待つことになるので、
 * 黙って受け入れずに例外を投げます。
 */
function assertValidLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(
      `ResizableSemaphore: limit must be a positive integer, but got ${limit.toString()}`,
    );
  }
}
