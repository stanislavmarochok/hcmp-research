import * as tf from 'npm:@tensorflow/tfjs@4.22.0';
import { setThreadsCount, setWasmPaths } from 'npm:@tensorflow/tfjs-backend-wasm@4.22.0';
import { load } from 'npm:nsfwjs@4.4.0/core';
import { initPhoton, PhotonImage, resize, SamplingFilter } from 'npm:@cf-wasm/photon@0.4.0/others';
import { imageSize } from 'npm:image-size@2.0.2';

const path = 'https://cdn.jsdelivr.net/npm/';
const weights = 'https://raw.githubusercontent.com/infinitered/nsfwjs/2286f17b7efee1558356dc8736391e63c6959a6e/models/mobilenet_v2/';
const side = 224;

let model: ReturnType<typeof load> | undefined;
let photon: Promise<unknown> | undefined;

async function loadModel() {
  tf.enableProdMode();
  tf.env().set('WASM_HAS_MULTITHREAD_SUPPORT', false);
  setThreadsCount(1);
  setWasmPaths(path + '@tensorflow/tfjs-backend-wasm@4.22.0/dist/', true);
  if (!await tf.setBackend('wasm')) throw new Error('WASM backend unavailable');
  return load(weights);
}

async function loadDecoder() {
  const response = await fetch(path + '@cf-wasm/photon@0.4.0/dist/lib/photon_rs_bg.wasm');
  if (!response.ok) throw new Error('Image decoder unavailable');
  return initPhoton({ module_or_path: await response.arrayBuffer() });
}

function animated(bytes: Uint8Array, type?: string) {
  if (type === 'webp') {
    return bytes[12] === 86 && bytes[13] === 80 && bytes[14] === 56 && bytes[15] === 88 && (bytes[20] & 2) !== 0;
  }
  if (type !== 'png') return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const chunk = view.getUint32(offset + 4);
    if (chunk === 0x6163544c) return true; // acTL
    if (chunk === 0x49444154 || chunk === 0x49454e44) return false; // IDAT / IEND
    offset += 12 + view.getUint32(offset);
  }
  return false;
}

export function explicitContent(predictions: { className: string; probability: number }[]) {
  const porn = predictions.find((prediction) => prediction.className === 'Porn')?.probability;
  const hentai = predictions.find((prediction) => prediction.className === 'Hentai')?.probability;
  if (typeof porn !== 'number' || !Number.isFinite(porn) || typeof hentai !== 'number' || !Number.isFinite(hentai)) {
    throw new Error('Invalid classifier output');
  }
  return porn + hentai >= .75;
}

export async function classifyImage(image: string): Promise<'approved' | 'rejected' | 'pending'> {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/.exec(image);
  if (!match) return 'pending';
  const bytes = Uint8Array.from(atob(match[2]), (value) => value.charCodeAt(0));
  let dimensions;
  try { dimensions = imageSize(bytes); } catch { return 'pending'; }
  const type = match[1] === 'jpeg' ? 'jpg' : match[1];
  if (dimensions.type !== type || dimensions.width * dimensions.height > 14_000_000 || animated(bytes, type)) return 'pending';

  const [classifier] = await Promise.all([model ??= loadModel(), photon ??= loadDecoder()]);
  const source = PhotonImage.new_from_byteslice(bytes);
  try {
    const thumbnail = resize(source, side, side, SamplingFilter.Triangle);
    try {
      const rgba = thumbnail.get_raw_pixels();
      const rgb = new Int32Array(side * side * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
        const alpha = rgba[i + 3] / 255;
        for (let c = 0; c < 3; c++) rgb[j + c] = Math.round(rgba[i + c] * alpha + 255 * (1 - alpha));
      }
      const tensor = tf.tensor3d(rgb, [side, side, 3], 'int32');
      try { return explicitContent(await classifier.classify(tensor, 5)) ? 'rejected' : 'approved'; }
      finally { tensor.dispose(); }
    } finally { thumbnail.free(); }
  } finally { source.free(); }
}
