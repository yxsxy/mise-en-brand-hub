// Feature: speaker photo helpers (browser only, plain canvas, no npm package).
// 1. shrinkPhoto: make the upload small (max 1024 px, JPEG) before it goes to Gemini.
// 2. cutOut: Gemini returns the person on plain white. This turns the white that touches the
//    edges transparent (flood fill), softens the edge, makes it grey and trims it.
// 2b. fadeLeft: for a single speaker, the left shoulder sits inside the block. If the frame
//    cut it, it fades out smoothly. (Two speakers fill half the block each, so their cut
//    shoulders meet the block edges and each other, like the reference flyers.)
// 3. greyOnly: the fallback when the Gemini edit fails. Black and white, no cut-out.
// Photos stay in the browser. They are never saved to ClickHouse or the repo.

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the photo."));
    img.src = src;
  });
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
}

export async function shrinkPhoto(file: File, max = 1024): Promise<string> {
  const img = await loadImage(await readFile(file));
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9);
}

const grey = (r: number, g: number, b: number) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

export async function cutOut(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const w = img.width;
  const h = img.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const light = (i: number) => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) > 226;

  // Flood fill from every edge pixel through light pixels: that is the background.
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (bg[i] || !light(i)) continue;
    bg[i] = 1;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }

  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const v = grey(px[o], px[o + 1], px[o + 2]);
    px[o] = px[o + 1] = px[o + 2] = v;
    if (bg[i]) {
      px[o + 3] = 0;
      continue;
    }
    // Soft edge: a light pixel next to the background becomes partly transparent.
    const x = i % w;
    const nearBg = (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (i >= w && bg[i - w]) || (i < w * (h - 1) && bg[i + w]);
    if (nearBg && v > 190) px[o + 3] = Math.round(255 * (1 - (v - 190) / 65));
    const y = (i - x) / w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  ctx.putImageData(data, 0, 0);
  if (maxX <= minX || maxY <= minY) throw new Error("No person found in the photo.");

  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  const octx = out.getContext("2d")!;
  octx.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

export async function fadeLeft(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const w = img.width;
  const h = img.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  let n = 0;
  for (let y = 0; y < h; y++) if (px[y * w * 4 + 3] > 200) n++;
  if (n < h * 0.08) return dataUrl; // The left shoulder is not cut.
  const f = Math.round(w * 0.22);
  for (let x = 0; x < f; x++) {
    const t = x / f;
    const k = t * t * (3 - 2 * t); // smoothstep: no visible band
    for (let y = 0; y < h; y++) px[(y * w + x) * 4 + 3] *= k;
  }
  ctx.putImageData(data, 0, 0);
  return c.toDataURL("image/png");
}

export async function greyOnly(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let o = 0; o < px.length; o += 4) px[o] = px[o + 1] = px[o + 2] = grey(px[o], px[o + 1], px[o + 2]);
  ctx.putImageData(data, 0, 0);
  return c.toDataURL("image/jpeg", 0.9);
}
