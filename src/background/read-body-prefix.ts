/**
 * タイトルを抽出するために読み込むレスポンスボディの上限バイト数。
 * `title`要素や文字コードを示す`meta`要素は`head`要素の中にあるので、
 * 通常のページではボディの先頭の数キロバイトから数十キロバイトに収まります。
 * 巨大なインラインのスクリプトやスタイルが先に置かれているページでも取りこぼさないように、
 * 余裕を持たせて1MiBに設定します。
 * 圧縮されているレスポンスでは、展開した後のバイト数を数えます。
 */
export const maxBodyBytes = 1024 * 1024;

/**
 * レスポンスボディを先頭から最大`maxBytes`バイトだけ読み込みます。
 * 上限に達したらボディの読み込みを中断するので、残りは転送されません。
 * ボディが上限より小さければ全体を返します。
 */
export async function readBodyPrefix(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  // ステータスコードが204の時などはボディが存在しません。
  if (response.body == null) {
    return new Uint8Array();
  }
  const chunks = await readChunks(response.body.getReader(), maxBytes);
  const bytes = new Uint8Array(
    chunks.reduce((length, chunk) => length + chunk.length, 0),
  );
  chunks.reduce((offset, chunk) => {
    bytes.set(chunk, offset);
    return offset + chunk.length;
  }, 0);
  return bytes;
}

/**
 * ストリームからチャンクを合計で最大`maxBytes`バイトになるまで読み込みます。
 * 上限に達したらストリームをキャンセルして、通信を中断します。
 * チャンクの大きさは相手のサーバ次第で、細切れに送られてくると数が非常に多くなります。
 * 再帰で配列を連結していくとチャンクの数の二乗の時間がかかるので、
 * ループで1つの配列に追加していきます。
 */
async function readChunks(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array[]> {
  const chunks: Uint8Array[] = [];
  let remaining = maxBytes;
  while (remaining > 0) {
    const result = await reader.read();
    if (result.done) {
      return chunks;
    }
    // 上限をまたぐチャンクは上限ちょうどで切り詰めます。
    const chunk = result.value.subarray(0, remaining);
    chunks.push(chunk);
    remaining -= chunk.length;
  }
  await reader.cancel();
  return chunks;
}
