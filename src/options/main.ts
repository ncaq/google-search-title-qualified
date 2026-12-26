import { loadSuspended, onSuspendedChanged, saveSuspended } from "../settings";

/** 設定画面のHTMLから指定したidの要素を型付きで取得します。 */
function getElement<T extends HTMLElement>(
  id: string,
  constructor: new () => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof constructor)) {
    // HTMLとスクリプトの食い違いはプログラミングミスなので例外を投げます。
    throw new Error(`#${id} is not ${constructor.name}`);
  }
  return element;
}

/** 読み込みや保存に失敗したことを画面に表示します。 */
function showError(status: HTMLElement, message: string, err: unknown): void {
  // eslint-disable-next-line no-console
  console.error(message, err);
  status.textContent = `${message} ${String(err)}`;
}

/**
 * 設定画面のエントリーポイント。
 */
async function main(): Promise<void> {
  const suspended = getElement("suspended", HTMLInputElement);
  const status = getElement("status", HTMLElement);

  // 他のタブの設定画面で変更された場合にも表示を追従させます。
  onSuspendedChanged((value) => {
    suspended.checked = value;
  });

  suspended.addEventListener("change", () => {
    const value = suspended.checked;
    saveSuspended(value).then(
      () => {
        status.textContent = "";
      },
      (err: unknown) => {
        // 保存できていないので、表示を保存されている状態に戻します。
        suspended.checked = !value;
        showError(status, "Failed to save the setting.", err);
      },
    );
  });

  try {
    suspended.checked = await loadSuspended();
    // 保存されている値を表示する前に操作されると食い違うので、読み込みが終わるまで無効にしています。
    suspended.disabled = false;
  } catch (err) {
    showError(status, "Failed to load the setting.", err);
  }
}

main().catch((e: unknown) => {
  throw e;
});
