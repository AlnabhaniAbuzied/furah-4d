// A small QR code encoder for the link printed on the picture report. It writes bytes (UTF-8) at error correction
// level M in versions 1 to 6, which hold up to 106 bytes: enough for the page's address. A longer text gets null.

const DATA = [0, 16, 28, 44, 64, 86, 108]; // data codewords of versions 1 to 6 at level M
const ECC = [0, 10, 16, 26, 18, 24, 16];   // error correction codewords of each block
const BLOCKS = [0, 1, 1, 1, 2, 2, 4];      // blocks (all of one length in these versions)

// Reed-Solomon over GF(256) with the polynomial x^8 + x^4 + x^3 + x^2 + 1
const EXP = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
function remainder(block, n) { // the n error correction codewords of a block
  let gen = [1];
  for (let i = 0; i < n; i++) { const g = new Array(gen.length + 1).fill(0); gen.forEach((c, j) => { g[j] ^= c; g[j + 1] ^= mul(c, EXP[i]); }); gen = g; }
  const rem = new Array(n).fill(0);
  for (const b of block) { const f = b ^ rem.shift(); rem.push(0); for (let j = 0; j < n; j++) rem[j] ^= mul(gen[j + 1], f); }
  return rem;
}

/** The modules of the QR code for a text: an array of rows, each an array of 0 (light) and 1 (dark). */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1; while (v <= 6 && bytes.length > DATA[v] - 2) v++;
  if (v > 6) return null;
  // the data: mode (bytes), length, the bytes, a terminator, then padding up to the version's capacity
  const bits = [], put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, DATA[v] * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < DATA[v] * 8; pad ^= 0xfd) put(pad, 8);
  const words = []; for (let i = 0; i < bits.length; i += 8) words.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  // blocks with their error correction, interleaved
  const nb = BLOCKS[v], len = DATA[v] / nb, blocks = [], ecc = [];
  for (let b = 0; b < nb; b++) { const blk = words.slice(b * len, (b + 1) * len); blocks.push(blk); ecc.push(remainder(blk, ECC[v])); }
  const stream = [];
  for (let i = 0; i < len; i++) for (const blk of blocks) put2(stream, blk[i]);
  for (let i = 0; i < ECC[v]; i++) for (const e of ecc) put2(stream, e[i]);
  // the fixed patterns
  const size = 17 + 4 * v, m = Array.from({ length: size }, () => new Array(size).fill(0)), fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r, c, dark) => { if (r >= 0 && c >= 0 && r < size && c < size) { m[r][c] = dark ? 1 : 0; fixed[r][c] = true; } };
  for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // timing
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) // the three finders, each with its light border
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) { const d = Math.max(Math.abs(dr - 3), Math.abs(dc - 3)); set(r0 + dr, c0 + dc, d <= 3 && d !== 2); }
  if (v > 1) for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(size - 7 + dr, size - 7 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1); // alignment
  for (let i = 0; i < 9; i++) { if (!fixed[8][i]) set(8, i, false); if (!fixed[i][8]) set(i, 8, false); } // room for the format bits
  for (let i = 0; i < 8; i++) { set(8, size - 1 - i, false); set(size - 1 - i, 8, false); }
  set(size - 8, 8, true);
  // the data, in two-column strips from the right, up and down in turn
  let k = 0, up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let j = 0; j < size; j++) { const r = up ? size - 1 - j : j; for (const c of [right, right - 1]) if (!fixed[r][c]) m[r][c] = stream[k++] || 0; }
    up = !up;
  }
  // the mask with the lowest penalty, and the format bits that name it
  const MASKS = [(r, c) => (r + c) % 2 === 0, r => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => (r * c) % 2 + (r * c) % 3 === 0, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2 === 0, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2 === 0];
  const build = mask => {
    const g = m.map((row, r) => row.map((x, c) => (!fixed[r][c] && MASKS[mask](r, c) ? x ^ 1 : x)));
    let rem = mask; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412, bit = i => (f >> i) & 1; // level M is 00, so the five data bits are the mask alone
    for (let i = 0; i <= 5; i++) g[i][8] = bit(i);
    g[7][8] = bit(6); g[8][8] = bit(7); g[8][7] = bit(8);
    for (let i = 9; i < 15; i++) g[8][14 - i] = bit(i);
    for (let i = 0; i < 8; i++) g[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) g[size - 15 + i][8] = bit(i);
    return g;
  };
  let best = null, low = Infinity;
  for (let mask = 0; mask < 8; mask++) { const g = build(mask), p = penalty(g); if (p < low) { low = p; best = g; } }
  return best;
}
function put2(stream, byte) { for (let i = 7; i >= 0; i--) stream.push((byte >> i) & 1); }
function penalty(g) { // how hard the pattern is to read: long runs, blocks, finder look-alikes, and an uneven share of dark
  const size = g.length, lines = [...g.map(r => r.join('')), ...g[0].map((_, c) => g.map(r => r[c]).join(''))];
  let p = 0;
  for (const s of lines) {
    for (const run of s.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
    for (const pat of ['10111010000', '00001011101']) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40;
  }
  for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) p += 3;
  const dark = g.reduce((a, r) => a + r.reduce((x, y) => x + y, 0), 0);
  return p + 10 * Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size));
}

/** The QR code as an SVG picture (dark modules on white, with the quiet border the readers need); null when the text is too long. */
export function qrSvg(text, border = 4) {
  const g = qrMatrix(text); if (!g) return null;
  const n = g.length + 2 * border;
  let d = '';
  g.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c]) { let e = c; while (e + 1 < row.length && row[e + 1]) e++; d += `M${c + border} ${r + border}h${e - c + 1}v1h-${e - c + 1}z`; c = e; } });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
