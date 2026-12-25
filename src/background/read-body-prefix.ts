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
 * ストリームからチャンクを合計で最大`remaining`バイトになるまで読み込みます。
 * 上限に達したらストリームをキャンセルして、通信を中断します。
 */
async function readChunks(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  remaining: number,
): Promise<Uint8Array[]> {
  if (remaining <= 0) {
    await reader.cancel();
    return [];
  }
  const result = await reader.read();
  if (result.done) {
    return [];
  }
  // 上限をまたぐチャンクは上限ちょうどで切り詰めます。
  const chunk = result.value.subarray(0, remaining);
  return [chunk, ...(await readChunks(reader, remaining - chunk.length))];
}
