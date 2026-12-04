import * as fs from "node:fs";
import * as zlib from "node:zlib";
const W = 1024, H = 1024;
const PAPER = [247, 243, 232], INK = [20, 20, 20];
const RED = [176, 30, 40], BLUE = [29, 78, 137], GOLD = [201, 162, 39];
const GREY = [120, 116, 108], LIGHT = [232, 227, 214];
const px = new Uint8Array(W * H * 4);
function set(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
}
function rect(x, y, w, h, c) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, c);
}
function line(x0, y0, x1, y1, c, t = 1) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let s = 0; s <= n; s++) {
    const x = Math.round(x0 + dx * s / n), y = Math.round(y0 + dy * s / n);
    for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) set(x + a, y + b, c);
  }
}
function disc(cx, cy, r, c) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++)
    if (x * x + y * y <= r * r) set(cx + x, cy + y, c);
}
function ring(cx, cy, r, c, t = 3) {
  for (let a = 0; a < 360; a++) {
    const rad = a * Math.PI / 180;
    for (let k = 0; k < t; k++)
      set(Math.round(cx + (r - k) * Math.cos(rad)), Math.round(cy + (r - k) * Math.sin(rad)), c);
  }
}
function tri(x0, y0, x1, y1, x2, y2, c) {
  const minX = Math.min(x0, x1, x2), maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2), maxY = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    const a = ((x1 - x) * (y2 - y) - (y1 - y) * (x2 - x)) / d;
    const b = ((x2 - x) * (y0 - y) - (y2 - y) * (x0 - x)) / d;
    if (a >= 0 && b >= 0 && a + b <= 1) set(x, y, c);
  }
}
const CRC_T = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_T[n] = c;
}
function crc32(b) {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const A = "0123456789abcdefghijklmnopqrstuv";
const F = {
  A: "ehhvhhh", B: "uhhuhhu", C: "ehggghe", D: "uhhhhhu",
  E: "vgugvgv", F: "vgugggg", G: "ehgnhhf", H: "hhhvhhh",
  I: "e44444e", J: "72222ic", K: "hikokih", L: "ggggggv",
  M: "hrllhhh", N: "hpljhhh", O: "ehhhhhe", P: "uhhuggg",
};
function glyph(ch) {
  const g = F[ch] || "0000000";
  const rows = [];
  for (let r = 0; r < 7; r++) rows.push(A.indexOf(g[r]));
  return rows;
}
function drawCh(ch, x, y, s, c) {
  const rows = glyph(ch);
  for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++)
    if (rows[r] & (16 >> col)) rect(x + col * s, y + r * s, s, s, c);
}
Object.assign(F, {
  Q: "ehhhlid", R: "uhhukih", S: "fgge11u", T: "v444444",
  U: "hhhhhhe", V: "hhhhha4", W: "hhhllla", X: "hha4ahh",
  Y: "hha4444", Z: "v1248gv", "0": "ehjlphe", "1": "4c4444e",
  "2": "eh168gv", "3": "v2421he", "4": "26aiv22", "5": "vgu11he",
  "6": "68guhhe", "7": "v124888", "8": "ehhehhe", "9": "ehhf12c",
});
Object.assign(F, {
  " ": "0000000", ".": "00000cc", ",": "0000c48", ":": "0cc0cc0",
  "-": "000e000", "'": "4480000", "$": "4fke5u4", "%": "pq248bj",
  "!": "4444404", "?": "eh16404", "/": "122488g", "(": "2488842",
  ")": "8422248", "&": "cik8lid", "+": "044e440",
});
function textW(s, sc) { return s.length * 6 * sc - sc; }
function drawText(s, x, y, sc, c) {
  for (let i = 0; i < s.length; i++) drawCh(s[i], x + i * 6 * sc, y, sc, c);
}
function wrap(s, sc, maxW) {
  const words = s.split(" "), lines = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (textW(t, sc) <= maxW) cur = t;
    else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}
function para(s, x, y, sc, c, maxW, lh) {
  const ls = wrap(s, sc, maxW);
  ls.forEach((l, i) => drawText(l, x, y + i * lh, sc, c));
  return ls.length;
}
function bars(x, y, w, h) {
  rect(x, y + h - 4, w, 4, INK);
  const bw = Math.floor(w / 5);
  const hs = [0.35, 0.55, 0.45, 0.8, 1.0];
  for (let i = 0; i < 5; i++) {
    const bh = Math.floor(h * hs[i]) - 8;
    rect(x + 8 + i * bw, y + h - 4 - bh, bw - 12, bh, i === 4 ? RED : BLUE);
  }
  line(x + 12, y + h - 30, x + w - 20, y + 8, RED, 5);
  tri(x + w - 34, y + 2, x + w - 8, y + 10, x + w - 30, y + 22, RED);
}
function globe(cx, cy, r, c) {
  disc(cx, cy, r, [214, 228, 240]);
  ring(cx, cy, r, c, 4);
  for (let k = -2; k <= 2; k++) {
    const yy = cy + k * Math.floor(r / 3);
    const hw = Math.floor(Math.sqrt(Math.max(0, r * r - (k * r / 3) ** 2)));
    line(cx - hw, yy, cx + hw, yy, c, 2);
  }
  for (let k = -1; k <= 1; k++)
    line(cx + k * Math.floor(r / 2), cy - r, cx + k * Math.floor(r / 2), cy + r, c, 2);
}
function parliament(x, y, w, h) {
  const bw = Math.floor(w / 5);
  rect(x, y + h - 14, w, 14, INK);
  for (let i = 0; i < 5; i++)
    rect(x + 6 + i * bw, y + 52, bw - 12, h - 66, BLUE);
  tri(x, y + 56, x + w / 2, y + 4, x + w, y + 56, RED);
  disc(x + w / 2, y + 30, 16, GOLD);
  rect(x + w / 2 - 3, y + 6, 6, 14, GOLD);
}
function quake(x, y, w, h) {
  line(x + 6, y + h - 20, x + w / 3, y + h - 52, INK, 5);
  line(x + w / 3, y + h - 52, x + w / 2, y + h - 26, INK, 5);
  line(x + w / 2, y + h - 26, x + 2 * w / 3, y + h - 58, INK, 5);
  line(x + 2 * w / 3, y + h - 58, x + w - 6, y + h - 22, INK, 5);
  rect(x + 30, y + 10, 44, 66, BLUE);
  rect(x + w - 84, y + 22, 44, 54, RED);
}
function chess(x, y, w, h) {
  const s = Math.floor(Math.min(w, h) / 5);
  const ox = x + Math.floor((w - 4 * s) / 2), oy = y + 6;
  for (let r = 0; r < 4; r++) for (let c2 = 0; c2 < 4; c2++)
    if ((r + c2) % 2 === 0) rect(ox + c2 * s, oy + r * s, s, s, INK);
  rect(ox - 2, oy - 2, 4 * s + 4, 3, INK);
  rect(ox - 2, oy + 4 * s - 1, 4 * s + 4, 3, INK);
  disc(ox + 2 * s, oy + 2 * s - 4, 12, RED);
  tri(ox + 2 * s - 12, oy + 2 * s + 2, ox + 2 * s + 12, oy + 2 * s + 2, ox + 2 * s, oy + 2 * s - 16, RED);
}
function sun(x, y, w, h) {
  const cx = x + w / 2, cy = y + 52;
  for (let a = 0; a < 12; a++) {
    const rad = a * Math.PI / 6;
    line(cx + 34 * Math.cos(rad), cy + 34 * Math.sin(rad), cx + 48 * Math.cos(rad), cy + 48 * Math.sin(rad), GOLD, 5);
  }
  disc(cx, cy, 30, GOLD);
  for (let i = 0; i < 3; i++)
    line(x + 6, y + h - 26 - i * 12, x + w - 6, y + h - 26 - i * 12, BLUE, 4);
}
function mall(x, y, w, h) {
  disc(x + 70, y + 18, 12, GREY);
  disc(x + 98, y + 8, 10, GREY);
  rect(x + 30, y + 50, w - 60, h - 64, BLUE);
  tri(x + 30, y + 50, x + w / 2, y + 18, x + w - 30, y + 50, RED);
  rect(x + 48, y + 70, 30, 22, PAPER);
  rect(x + 108, y + 70, 30, 22, PAPER);
  rect(x + 168, y + 70, 30, 22, PAPER);
  rect(x + 48, y + 112, 30, 22, PAPER);
  rect(x + 168, y + 112, 30, 22, PAPER);
  line(x + 118, y + 50, x + 132, y + 92, INK, 4);
  line(x + 132, y + 92, x + 120, y + 128, INK, 4);
  line(x + 120, y + 128, x + 138, y + 168, INK, 4);
  rect(x + 30, y + h - 14, w - 60, 14, INK);
}
function train(x, y, w, h) {
  rect(x + 10, y + 18, w - 20, 8, INK);
  rect(x + 10, y + 26, w - 20, 44, RED);
  rect(x + 24, y + 36, 36, 20, PAPER);
  rect(x + 80, y + 36, 36, 20, PAPER);
  rect(x + 136, y + 36, 36, 20, PAPER);
  rect(x + 192, y + 36, 36, 20, PAPER);
  rect(x + 10, y + 62, w - 20, 6, GOLD);
  disc(x + 50, y + 80, 10, INK);
  disc(x + w / 2, y + 80, 10, INK);
  disc(x + w - 50, y + 80, 10, INK);
  disc(x + w - 16, y + 48, 6, GOLD);
  rect(x, y + 94, w, 4, INK);
}
function panel(x, y, w, h) {
  rect(x, y, w, h, [255, 255, 255]);
  rect(x, y, w, 4, RED);
  for (let i = 0; i < 2; i++) rect(x, y + i, w, 1, INK);
  rect(x, y + h - 2, w, 2, INK);
}
function kicker(s, x, y) { drawText(s, x, y, 2, RED); }
rect(0, 0, W, H, PAPER);
rect(24, 22, 976, 3, INK);
drawText("THE DAILY WORLD", 24 + Math.floor((976 - textW("THE DAILY WORLD", 8)) / 2), 44, 8, INK);
drawText("FRIDAY 4 DECEMBER 2026", 24 + Math.floor((976 - textW("FRIDAY 4 DECEMBER 2026", 6)) / 2), 116, 6, RED);
rect(24, 168, 976, 3, INK);
panel(24, 184, 640, 268);
kicker("WAR IN UKRAINE", 328, 206);
drawText("KYIV MOURNS", 328, 228, 4, INK);
drawText("MALL DEAD", 328, 276, 4, INK);
para("CITY MOURNS 13 KILLED IN TWO DAYS OF STRIKES.", 328, 336, 3, INK, 304, 28);
mall(48, 216, 260, 200);
panel(680, 184, 296, 268);
bars(696, 196, 264, 90);
kicker("ECONOMY - US", 696, 296);
drawText("US JOBS DUE", 696, 316, 4, INK);
drawText("TODAY", 696, 360, 4, INK);
para("PAYROLLS OUT AT 8:30 ET.", 696, 404, 3, INK, 264, 22);
function story(x, y, w, pic, kick, head, sub) {
  panel(x, y, w, 252);
  pic(x + 16, y + 10, w - 32, 104);
  kicker(kick, x + 16, y + 122);
  para(head, x + 16, y + 142, 4, INK, w - 32, 30);
  para(sub, x + 16, y + 206, 3, [70, 66, 58], w - 32, 22);
}
story(24, 468, 304, parliament, "INDIA", "WOMEN'S BILLS PASS", "RAJYA SABHA VOTE 177-65.");
story(348, 468, 304, (x, y, w, h) => globe(x + w / 2, y + 52, 46, BLUE), "MIDDLE EAST", "UAE QUITS SUDAN QUAD", "UAE LEAVES GROUP ON SUDAN.");
story(672, 468, 304, (x, y, w, h) => globe(x + w / 2, y + 52, 46, RED), "UNITED NATIONS", "UN APPEALS $2.8BN AID", "GUTERRES SEEKS $2.8BN AID.");
story(24, 736, 304, quake, "DISASTER", "QUAKE HITS TURKEY", "MAGNITUDE 5.5 IN CORUM.");
story(348, 736, 304, train, "ASIA - 44-YEAR FIRST", "KIM RETURNS HOME", "XI-KIM PLEDGE DEEPER TIES.");
story(672, 736, 304, sun, "CLIMATE", "EL NINO RECORD PEAK", "STRONGEST EVER. PEAK DEC-JAN.");
const foot = "8 STORIES - ONE DAY - FRIDAY 4 DECEMBER 2026";
drawText(foot, Math.floor((W - textW(foot, 2)) / 2), 998, 2, GREY);
const out = process.env.MAKEFUN_OUTPUT_DIR || "out";
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + "/entry.png", png());
