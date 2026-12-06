// What each program computes once its bug is fixed.
//
// One function per challenge id: (seed) -> the correct 32-bit result.
// Each mirrors the program in programs/ line for line, including the order in
// which random numbers are drawn. tests/ checks them against the real programs.
import { Rng, u32 } from "./core.js";

const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };

export const REFS = {
  "py-hello"(seed) {
    const r = new Rng(seed, 0x101);
    let t = 0;
    for (let i = 0; i < 5; i++) t += r.below(1000);
    return u32(t);
  },
  "py-traceback"(seed) {
    const r = new Rng(seed, 0x102);
    let t = 0;
    for (let i = 0; i < 200; i++) {
      r.below(40);
      const q = 1 + r.below(9);
      const unit = 100 + r.below(900);
      t += q * unit;
    }
    return u32(t);
  },
  "py-breakpoint"(seed) {
    const r = new Rng(seed, 0x103);
    let acc = 7;
    for (let i = 0; i < 12; i++) acc = (acc * 31 + r.below(1000)) % 1000003;
    return u32(acc);
  },
  "py-stack"(seed) {
    const r = new Rng(seed, 0x104);
    let t = 0;
    for (let b = 0; b < 6; b++) {
      const high = [];
      for (let i = 0; i < 8; i++) { const v = r.below(100); if (v > 70) high.push(v); }
      t += high.length * 1000 + (high.length ? Math.max(...high) : 0);
    }
    return u32(t);
  },
  "py-alias"(seed) {
    const r = new Rng(seed, 0x105);
    let t = 0;
    for (let i = 0; i < 20; i++) {
      r.below(6);
      const y = r.below(4);
      const v = 1 + r.below(9);
      t += (y + 1) * v;
    }
    return u32(t);
  },
  "py-conditional"(seed) {
    const r = new Rng(seed, 0x106);
    const penaltyAt = 30000 + r.below(15000);
    let balance = 1000;
    for (let i = 0; i < 50000; i++) {
      const roll = r.below(10);
      if (i === penaltyAt) balance = Math.max(0, balance - 5000000);
      else if (roll < 5) balance += 1 + r.below(500);
      else if (roll < 9) { const a = 1 + r.below(500); if (a <= balance) balance -= a; }
      else balance = Math.max(0, balance - (1 + r.below(3)));
    }
    return u32(balance);
  },
  "py-postmortem"(seed) {
    const r = new Rng(seed, 0x107);
    const quiet = 400 + r.below(500);
    let t = 0;
    for (let g = 0; g < 1000; g++) {
      const size = g === quiet ? 0 : 1 + r.below(6);
      let sum = 0;
      for (let i = 0; i < size; i++) sum += r.below(1000);
      t += (size ? Math.floor(sum / size) : 0) * (g % 7 + 1);
    }
    return u32(t);
  },
  "py-swallow"(seed) {
    const r = new Rng(seed, 0x108);
    const prices = [250, 1200, 75, 4000];
    let t = 0;
    for (let i = 0; i < 300; i++) {
      const p = prices[r.below(4)];
      r.below(5);
      t += p * (1 + r.below(20));
    }
    return u32(t);
  },
  "py-pipeline"(seed) {
    const r = new Rng(seed, 0x109);
    const n = [];
    for (let i = 0; i < 400; i++) n.push(1 + r.below(5000));
    n.sort((a, b) => a - b);
    let t = 0;
    for (let i = 1; i < n.length; i++) t += (n[i] - n[i - 1]) ** 2;
    return u32(t);
  },
  "c-warnings"(seed) {
    const r = new Rng(seed, 0x201);
    let open = 0;
    for (let i = 0; i < 64; i++) { const f = r.below(8); if ((f & 1) && !(f & 4)) open++; }
    return open;
  },
  "c-segfault"(seed) {
    const r = new Rng(seed, 0x202);
    const rates = [12, 7, 19, 4, 1];
    let t = 0;
    for (let i = 0; i < 500; i++) { const rate = rates[r.below(5)]; t += rate * (1 + r.below(50)); }
    return u32(t);
  },
  "c-step"(seed) {
    const r = new Rng(seed, 0x203);
    let t = 0;
    for (let i = 0; i < 10; i++) t += (1 + r.below(99)) * (i + 1);
    return u32(t);
  },
  "c-hang"(seed) {
    const r = new Rng(seed, 0x204);
    const oddOne = 50 + r.below(100);
    let t = 0;
    for (let i = 0; i < 200; i++) {
      const a = 1 + r.below(5000);
      let b = 1 + r.below(5000);
      if (i === oddOne) b = 0;
      t += gcd(a, b);
    }
    return u32(t);
  },
  "c-watch"(seed) {
    const r = new Rng(seed, 0x205);
    const cal = 1000 + r.below(9000);
    const samples = new Array(8).fill(0);
    for (let i = 0; i < 40; i++) samples[i % 8] = r.below(500);
    return Math.imul(samples.reduce((a, b) => a + b, 0), cal) >>> 0;
  },
  "c-conditional"(seed) {
    const r = new Rng(seed, 0x206);
    const longRecord = 12000 + r.below(6000);
    let t = 0;
    for (let rec = 0; rec < 20000; rec++) {
      let h;
      if (rec === longRecord) {
        h = 400;
        for (let j = 0; j < 400; j++) { const b = r.below(3); h = (Math.imul(h, 31) + (j >= 40 && j < 340 ? 7 : b)) >>> 0; }
      } else {
        const len = 16 + r.below(48);
        h = len;
        for (let j = 0; j < len; j++) h = (Math.imul(h, 31) + r.below(3)) >>> 0;
      }
      t = (t + h) >>> 0;
    }
    return t;
  },
  "c-memory"(seed) {
    const r = new Rng(seed, 0x207);
    const names = ["valve", "pump", "sensor", "actuator", "relay", "gauge", "manifold", "filter"];
    let t = 0;
    for (let i = 0; i < 40; i++) {
      const name = names[r.below(8)];
      const weight = 1 + r.below(60000);
      let h = 5381;
      for (const ch of name) h = (Math.imul(h, 33) + ch.charCodeAt(0)) >>> 0;
      t = (t + Math.imul(h, weight)) >>> 0;
    }
    return t;
  },
  "c-asan"(seed) {
    const r = new Rng(seed, 0x208);
    let t = 0;
    for (let i = 0; i < 256; i++) t += r.below(1000) * (i + 1);
    for (let i = 0; i < 256; i++) t += r.below(1000);
    return u32(t);
  },
};
