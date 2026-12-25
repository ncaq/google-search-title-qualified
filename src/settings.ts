import { storage } from "webextension-polyfill";

/**
 * ストレージに保存するときのキー。
 * 設定はキーごとに独立して検証と保存を行います。
 * 1つのキーの値が壊れていても他の設定を巻き込まないようにするためです。
 */
const suspendedKey = "suspended";

/** 一時停止の既定値。インストール直後は動作している状態にします。 */
export const defaultSuspended = false;

/**
 * 一時停止の保存先。
 * 通信量を気にするかどうかはその端末が使っている回線によって決まるので、
 * 他の端末に同期される`storage.sync`ではなく端末ごとに閉じた`storage.local`に保存します。
 */
const suspendedArea = "local";

/**
 * ストレージから読み出した値を一時停止の設定として解釈します。
 * 未設定や真偽値でない値は既定値として扱います。
 */
export function parseSuspended(value: unknown): boolean {
  return typeof value === "boolean" ? value : defaultSuspended;
}

/** タイトルの取得を一時停止しているかを読み込みます。 */
export async function loadSuspended(): Promise<boolean> {
  const items = await storage[suspendedArea].get(suspendedKey);
  return parseSuspended(items[suspendedKey]);
}

/** タイトルの取得を一時停止するかを保存します。 */
export async function saveSuspended(value: boolean): Promise<void> {
  await storage[suspendedArea].set({ [suspendedKey]: value });
}

/**
 * 一時停止の設定が変更されたときに呼び出されるリスナーを登録します。
 * 設定が削除された場合は既定値が渡されます。
 */
export function onSuspendedChanged(listener: (value: boolean) => void): void {
  storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== suspendedArea) {
      return;
    }
    if (!Object.hasOwn(changes, suspendedKey)) {
      return;
    }
    listener(parseSuspended(changes[suspendedKey].newValue));
  });
}
