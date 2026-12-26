import {
  loadFetchConcurrency,
  maxFetchConcurrency,
  minFetchConcurrency,
  normalizeFetchConcurrency,
  onFetchConcurrencyChanged,
  saveFetchConcurrency,
} from "../settings";

/** 並列問い合わせ数の入力欄を取得します。 */
function selectFetchConcurrencyInput(): HTMLInputElement {
  const input = document.getElementById("fetch-concurrency");
  if (!(input instanceof HTMLInputElement)) {
    // HTMLとスクリプトが食い違っているプログラミングミスなので例外を投げます。
    throw new Error("fetch-concurrency input is not found");
  }
  return input;
}

/**
 * 入力された並列問い合わせ数を保存します。
 * 数値入力の`min`と`max`属性は範囲外の入力を防がないので、
 * 有効な範囲の整数に丸めてから保存して、丸めた結果を入力欄にも書き戻します。
 */
async function saveInput(input: HTMLInputElement): Promise<void> {
  const value = normalizeFetchConcurrency(input.valueAsNumber);
  input.value = value.toString();
  await saveFetchConcurrency(value);
}

/** 設定画面のエントリーポイント。 */
async function main(): Promise<void> {
  const input = selectFetchConcurrencyInput();
  input.min = minFetchConcurrency.toString();
  input.max = maxFetchConcurrency.toString();
  // 他のタブで開いた設定画面での変更にも追従します。
  onFetchConcurrencyChanged((value) => {
    input.value = value.toString();
  });
  input.addEventListener("change", () => {
    saveInput(input).catch((err: unknown) => {
      // eslint-disable-next-line no-console
      console.error("failed to save fetch concurrency.", err);
    });
  });
  input.value = (await loadFetchConcurrency()).toString();
}

main().catch((e: unknown) => {
  throw e;
});
