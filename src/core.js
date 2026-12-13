// Engine Doctor core: engine sound synthesis + acoustic fault analysis.
// Works in the browser (window.ED) and in Node (module.exports).
(function (G) {
  const TAU = Math.PI * 2;

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  }
  function rms(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length) || 1e-9; }
  function resonator(f, bw, sr) {
    const r = Math.exp(-Math.PI * bw / sr), c1 = 2 * r * Math.cos(TAU * f / sr), c2 = -r * r;
    let y1 = 0, y2 = 0;
    return (x) => { const y = c1 * y1 + c2 * y2 + x; y2 = y1; y1 = y; return y; };
  }

  // Simulated turbofan: shaft (N1) at f1, 22 fan blades -> blade-pass frequency.
  const F1 = 95, BLADES = 22;
  function synth(kind, sr = 22050, dur = 3, seed = 7) {
    const n = Math.floor(sr * dur), r = rng(seed);
    const base = new Float32Array(n), extra = new Float32Array(n);
    const f1 = F1 * (0.97 + 0.06 * r()), bpf = f1 * BLADES;
    let a1 = 0.22, a2 = 0.07, a3 = 0.03;
    if (kind === 'imbalance') a1 = 0.9;
    if (kind === 'misalign') { a1 = 0.3; a2 = 0.62; a3 = 0.28; }
    let lp = 0;
    const resB = resonator(4800, 500, sr), resR = resonator(6300, 900, sr), resC = resonator(70, 50, sr);
    let nextB = 0, nextR = 0.003;
    const fb = f1 * 3.71; // outer-race defect rate: not a whole multiple of shaft speed
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let s = a1 * Math.sin(TAU * f1 * t) + a2 * Math.sin(TAU * 2 * f1 * t + 0.4) + a3 * Math.sin(TAU * 3 * f1 * t + 1.1);
      const bm = kind === 'blade' ? 1 + 0.85 * Math.sin(TAU * f1 * t) : 1;
      s += 0.16 * bm * Math.sin(TAU * bpf * t) + 0.05 * Math.sin(TAU * 2 * bpf * t);
      const w = r() * 2 - 1; lp += 0.08 * (w - lp); s += lp * 1.6 + w * 0.04;
      base[i] = s;
      if (kind === 'bearing') { let imp = 0; if (t >= nextB) { imp = 1; nextB += (1 / fb) * (0.96 + 0.08 * r()); } extra[i] = resB(imp); }
      if (kind === 'blade') { let imp = 0; if (t >= nextR) { imp = r() * 2 - 1; nextR += 1 / f1; } extra[i] = resR(imp); }
      if (kind === 'combustion') extra[i] = resC(w);
    }
    const gain = { bearing: 0.7, blade: 0.35, combustion: 0.9 }[kind] || 0;
    const k = gain ? gain * rms(base) / rms(extra) : 0;
    const out = new Float32Array(n); let peak = 0;
    for (let i = 0; i < n; i++) {
      let s = base[i] + k * extra[i];
      if (kind === 'combustion') { const t = i / sr; s *= 1 + 0.45 * Math.sin(TAU * 6.5 * t + 0.6 * Math.sin(TAU * 0.7 * t)); }
      out[i] = s; peak = Math.max(peak, Math.abs(s));
    }
    // short fade in/out to avoid clicks
    const fade = Math.floor(sr * 0.05);
    for (let i = 0; i < n; i++) { const g = Math.min(1, i / fade, (n - 1 - i) / fade); out[i] = out[i] / peak * 0.85 * g; }
    return out;
  }

  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -TAU / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let j = 0; j < len / 2; j++) {
          const k = i + j, l = k + len / 2;
          const tr = re[l] * cr - im[l] * ci, ti = re[l] * ci + im[l] * cr;
          re[l] = re[k] - tr; im[l] = im[k] - ti; re[k] += tr; im[k] += ti;
          const nc = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nc;
        }
      }
    }
  }

  function spectrum(x, sr, N = 8192) {
    const hop = N / 2, P = new Float64Array(N / 2), win = new Float64Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(TAU * i / (N - 1));
    let frames = 0;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let s = 0; s + N <= Math.max(x.length, N); s += hop) {
      for (let i = 0; i < N; i++) { re[i] = (x[s + i] || 0) * win[i]; im[i] = 0; }
      fft(re, im);
      for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
      frames++;
    }
    for (let k = 0; k < N / 2; k++) P[k] = P[k] / frames + 1e-12;
    return { P, df: sr / N };
  }

  function bandKurtosis(x, sr, lo, hi, N = 4096) {
    if (hi <= lo) return 3;
    const re = new Float64Array(N), im = new Float64Array(N);
    const a = Math.round(lo / sr * N), b = Math.round(hi / sr * N);
    let m2 = 0, m4 = 0, cnt = 0;
    for (let s = 0; s + N <= x.length; s += N) {
      for (let i = 0; i < N; i++) { re[i] = x[s + i]; im[i] = 0; }
      fft(re, im);
      for (let k = 0; k < N; k++) { const kk = k <= N / 2 ? k : N - k; if (kk < a || kk > b) { re[k] = 0; im[k] = 0; } }
      for (let k = 0; k < N; k++) im[k] = -im[k]; // inverse via conjugate
      fft(re, im);
      for (let i = N / 8; i < N - N / 8; i++) { const y = re[i] / N, y2 = y * y; m2 += y2; m4 += y2 * y2; cnt++; }
    }
    if (!cnt) return 3;
    m2 /= cnt; m4 /= cnt; return m4 / (m2 * m2 + 1e-30);
  }

  const db = (v) => 10 * Math.log10(v);
  const sig = (v) => 1 / (1 + Math.exp(-v));

  function analyze(input, sr) {
    // Use up to 8 s from the middle of the clip
    let x = input;
    const max = Math.floor(sr * 8);
    if (x.length > max) { const s = Math.floor((x.length - max) / 2); x = x.subarray(s, s + max); }
    const { P, df } = spectrum(x, sr);
    const nb = P.length, bin = (f) => Math.max(1, Math.min(nb - 1, Math.round(f / df)));
    const pk = (f, w = 2) => { const b = bin(f); let m = 0; for (let k = b - w; k <= b + w; k++) if (k > 0 && k < nb) m = Math.max(m, P[k]); return m; };
    const floor = (f, hw = 40) => {
      const b = bin(f), h = Math.max(6, Math.round(hw / df)), a = [];
      for (let k = b - h; k <= b + h; k++) if (k > 0 && k < nb && Math.abs(k - b) > 3) a.push(P[k]);
      a.sort((p, q) => p - q); return a[a.length >> 1] || 1e-12;
    };
    const prom = (f) => db(pk(f) / floor(f));

    // Shaft speed: best harmonic family between 30 and 300 Hz
    let f1 = 0, best = -1e9;
    for (let f = 30; f <= 300; f += df) {
      const p = prom(f);
      if (p < 6) continue;
      const sc = p + 0.5 * Math.max(0, prom(2 * f)) + 0.3 * Math.max(0, prom(3 * f));
      if (sc > best) { best = sc; f1 = f; }
    }
    // refine to the local max bin
    if (f1) { let b = bin(f1); for (let k = b - 2; k <= b + 2; k++) if (P[k] > P[b]) b = k; f1 = b * df; }
    const p1 = f1 ? prom(f1) : 0, p2 = f1 ? prom(2 * f1) : 0, p3 = f1 ? prom(3 * f1) : 0;
    const r21 = f1 ? db(pk(2 * f1) / pk(f1)) : -40;

    // Blade-pass frequency: most prominent tone 600 Hz – 5 kHz
    let bpf = 0, bp = 6;
    const top = Math.min(5000, sr / 2 - 300);
    for (let f = 600; f <= top; f += df) { const p = prom(f); if (p > bp) { bp = p; bpf = f; } }
    let sb = -40;
    if (bpf && f1) sb = db((pk(bpf - f1) + pk(bpf + f1)) / 2 / pk(bpf));

    // Impulsiveness (kurtosis) of the 2.5–9 kHz band, where bearing and rub impacts ring
    const kurt = bandKurtosis(x, sr, 2500, Math.min(9000, sr / 2 - 100));

    // Loudness flutter (25 ms frames)
    const fl = Math.floor(sr * 0.025), fr = [];
    for (let s = 0; s + fl <= x.length; s += fl) { let e = 0; for (let i = s; i < s + fl; i++) e += x[i] * x[i]; fr.push(Math.sqrt(e / fl)); }
    const mean = fr.reduce((a, b) => a + b, 0) / (fr.length || 1);
    const cv = Math.sqrt(fr.reduce((a, b) => a + (b - mean) ** 2, 0) / (fr.length || 1)) / (mean || 1);

    // Low-frequency rumble: broadband floor 30-150 Hz vs 300-1500 Hz
    const band = (a, b) => { const v = []; for (let k = bin(a); k <= bin(b); k++) v.push(P[k]); v.sort((p, q) => p - q); return v[v.length >> 1]; };
    const lf = db(band(30, 150) / band(300, 1500));

    const feat = { f1, p1, p2, p3, r21, bpf, bp, sb, kurt, cv, lf };
    const raw = {
      imbalance: sig((p1 - 26) / 2) * sig((-r21 - 6) / 2),
      misalign: sig((r21 + 4) / 2) * sig((p2 - 15) / 3),
      bearing: sig((kurt - 4.3) / 0.25) * sig((-sb - 14) / 2),
      blade: sig((sb + 15) / 2.5),
      combustion: sig((cv - 0.18) / 0.03),
    };
    let healthy = 1; for (const k in raw) healthy *= 1 - raw[k];
    const all = { healthy, ...raw };
    const tot = Object.values(all).reduce((a, b) => a + b, 0);
    const scores = {}; for (const k in all) scores[k] = all[k] / tot;
    const verdict = Object.keys(scores).reduce((a, b) => (scores[b] > scores[a] ? b : a));
    return { feat, scores, verdict, P, df };
  }

  const api = { synth, analyze, spectrum, F1, BLADES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.ED = api;
})(typeof window !== 'undefined' ? window : globalThis);
