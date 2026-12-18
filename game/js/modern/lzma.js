// Minimal LZMA ("alone" / .lzma) decoder, port of the public-domain reference decoder (LzmaSpec.cpp by Igor Pavlov).
const kNumBitModelTotalBits = 11, kBitModelTotal = 1 << 11, kNumMoveBits = 5, kTopValue = 1 << 24;
class RangeDecoder {
  constructor(buf, pos) { this.buf = buf; this.pos = pos; this.range = 0xFFFFFFFF; this.code = 0; this.corrupted = false; if (this.byte() !== 0) this.corrupted = true; for (let i = 0; i < 4; i++) this.code = ((this.code << 8) | this.byte()) >>> 0; if (this.code === this.range) this.corrupted = true; }
  byte() { return this.pos < this.buf.length ? this.buf[this.pos++] : 0; }
  normalize() { if (this.range < kTopValue) { this.range = (this.range << 8) >>> 0; this.code = ((this.code << 8) | this.byte()) >>> 0; } }
  direct(n) { let res = 0; do { this.range >>>= 1; this.code = (this.code - this.range) >>> 0; const t = 0 - (this.code >>> 31); this.code = (this.code + (this.range & t)) >>> 0; this.normalize(); res = ((res << 1) + (t + 1)) >>> 0; } while (--n); return res; }
  bit(probs, i) {
    let v = probs[i]; const bound = (this.range >>> kNumBitModelTotalBits) * v;
    if (this.code < bound) { v += (kBitModelTotal - v) >>> kNumMoveBits; this.range = bound >>> 0; probs[i] = v; this.normalize(); return 0; }
    v -= v >>> kNumMoveBits; this.code = (this.code - bound) >>> 0; this.range = (this.range - bound) >>> 0; probs[i] = v; this.normalize(); return 1;
  }
}
const initProbs = n => { const a = new Uint16Array(n); a.fill(kBitModelTotal >>> 1); return a; };
function bitTree(rc, probs, base, numBits) { let m = 1; for (let i = 0; i < numBits; i++) m = (m << 1) + rc.bit(probs, base + m); return m - (1 << numBits); }
function bitTreeReverse(rc, probs, base, numBits) { let m = 1, sym = 0; for (let i = 0; i < numBits; i++) { const b = rc.bit(probs, base + m); m = (m << 1) + b; sym |= b << i; } return sym; }
class LenDecoder {
  constructor() { this.choice = initProbs(2); this.low = initProbs(16 << 3); this.mid = initProbs(16 << 3); this.high = initProbs(256); }
  decode(rc, posState) { if (!rc.bit(this.choice, 0)) return bitTree(rc, this.low, posState << 3, 3); if (!rc.bit(this.choice, 1)) return 8 + bitTree(rc, this.mid, posState << 3, 3); return 16 + bitTree(rc, this.high, 0, 8); }
}
// data: Uint8Array starting with 5 props bytes + 8 bytes size; returns Uint8Array
export function lzmaDecode(data, outSizeHint) {
  let d = data[0]; const lc = d % 9; d = (d / 9) | 0; const lp = d % 5; const pb = (d / 5) | 0;
  let dictSize = data[1] | (data[2] << 8) | (data[3] << 16) | (data[4] << 24); dictSize >>>= 0; if (dictSize < 4096) dictSize = 4096;
  let unpackSize = 0, known = false; let allFF = true; for (let i = 0; i < 8; i++) if (data[5 + i] !== 0xFF) allFF = false;
  if (!allFF) { unpackSize = data[5] | (data[6] << 8) | (data[7] << 16) | (data[8] << 24); unpackSize >>>= 0; unpackSize += (data[9] | (data[10] << 8) | (data[11] << 16) | (data[12] << 24)) * 4294967296; known = true; }
  let out = new Uint8Array(known ? unpackSize : (outSizeHint || 1 << 20)); let op = 0;
  const ensure = n => { if (op + n <= out.length) return; let m = out.length * 2; while (m < op + n) m *= 2; const o = new Uint8Array(m); o.set(out.subarray(0, op)); out = o; };
  const rc = new RangeDecoder(data, 13);
  const literalProbs = initProbs(0x300 << (lc + lp));
  const posSlot = initProbs(4 << 6), posDecoders = initProbs(1 + 128 - 14), align = initProbs(16);
  const isMatch = initProbs(12 << 4), isRep = initProbs(12), isRepG0 = initProbs(12), isRepG1 = initProbs(12), isRepG2 = initProbs(12), isRep0Long = initProbs(12 << 4);
  const lenDec = new LenDecoder(), repLenDec = new LenDecoder();
  let rep0 = 0, rep1 = 0, rep2 = 0, rep3 = 0, state = 0; const pbMask = (1 << pb) - 1, lpMask = (1 << lp) - 1;
  const getByte = dist => out[op - dist];
  while (true) {
    if (known && op >= unpackSize) break;
    if (rc.pos > data.length + 4) break; // input exhausted (no end marker)
    const posState = op & pbMask;
    if (rc.bit(isMatch, (state << 4) + posState) === 0) {
      const prev = op > 0 ? out[op - 1] : 0; const base = 0x300 * (((op & lpMask) << lc) + (prev >>> (8 - lc)));
      let sym = 1;
      if (state >= 7) { let matchByte = getByte(rep0 + 1); do { const matchBit = (matchByte >>> 7) & 1; matchByte <<= 1; const b = rc.bit(literalProbs, base + ((1 + matchBit) << 8) + sym); sym = (sym << 1) | b; if (matchBit !== b) break; } while (sym < 0x100); }
      while (sym < 0x100) sym = (sym << 1) | rc.bit(literalProbs, base + sym);
      ensure(1); out[op++] = sym & 0xFF; state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6; continue;
    }
    let len;
    if (rc.bit(isRep, state)) {
      if (op === 0) throw new Error('lzma: corrupted');
      if (rc.bit(isRepG0, state) === 0) {
        if (rc.bit(isRep0Long, (state << 4) + posState) === 0) { state = state < 7 ? 9 : 11; ensure(1); out[op] = out[op - rep0 - 1]; op++; continue; }
      } else {
        let dist;
        if (rc.bit(isRepG1, state) === 0) dist = rep1; else { if (rc.bit(isRepG2, state) === 0) dist = rep2; else { dist = rep3; rep3 = rep2; } rep2 = rep1; }
        rep1 = rep0; rep0 = dist;
      }
      len = repLenDec.decode(rc, posState); state = state < 7 ? 8 : 11;
    } else {
      rep3 = rep2; rep2 = rep1; rep1 = rep0;
      len = lenDec.decode(rc, posState); state = state < 7 ? 7 : 10;
      // distance
      let lenState = len; if (lenState > 3) lenState = 3;
      const slot = bitTree(rc, posSlot, lenState << 6, 6);
      if (slot < 4) rep0 = slot;
      else {
        const numDirect = (slot >>> 1) - 1; let dist = ((2 | (slot & 1)) << numDirect) >>> 0;
        if (slot < 14) dist += bitTreeReverse(rc, posDecoders, dist - slot, numDirect);
        else { dist += rc.direct(numDirect - 4) << 4; dist += bitTreeReverse(rc, align, 0, 4); }
        rep0 = dist >>> 0;
      }
      if (rep0 === 0xFFFFFFFF) break; // end marker
    }
    len += 2; if (rep0 >= op) throw new Error('lzma: bad distance');
    if (op + len > 64 << 20) throw new Error("lzma: too big"); ensure(len); for (let i = 0; i < len; i++) { out[op] = out[op - rep0 - 1]; op++; }
  }
  return out.subarray(0, op);
}
