// Brain World core: a creature that learns, from reward alone, to walk, grasp, listen, read and write.
// No DOM here, so node can run it headlessly (test_brain.mjs) and index.html can draw it in 3D.
//
// Brain: a fixed random sparse expansion of the senses (like cerebellar granule cells or the
// insect mushroom body) feeds an actor-critic. Dopamine is the TD error; eligibility traces tag
// recently used synapses; weights change only when trace x dopamine (a three-factor rule).
// No backprop, no hand-coded behaviour. See guides/build-a-brain-like-learner.md.

export function rng(seed) {   // mulberry32: seeded, so runs are repeatable. f.state can be saved and set.
  const f = () => {
    const a = f.state = (f.state + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.state = seed >>> 0;
  return f;
}

export const ARENA = 8, RAYS = 15, FOV = 1.4, FOVEA = 0.2, REACH = 1.0, OBJ_R = 0.4;
export const BODY = ["push left leg", "push right leg", "lift left leg", "lift right leg", "grasp"];
// Pen strokes on a 5x5 pad. Letters are pairs of strokes, and the fovea sees the same bitmaps,
// so the letters it reads and the letters it writes are the same shapes.
export const PEN = ["top bar", "bottom bar", "left bar", "middle bar", "/", "\\"];
const STROKE_CELLS = [
  [0, 1, 2, 3, 4].map(c => [0, c]), [0, 1, 2, 3, 4].map(c => [4, c]),
  [0, 1, 2, 3, 4].map(r => [r, 0]), [0, 1, 2, 3, 4].map(r => [r, 2]),
  [0, 1, 2, 3, 4].map(r => [r, 4 - r]), [0, 1, 2, 3, 4].map(r => [r, r]),
];
export const LETTERS = [["T", [0, 3]], ["L", [2, 1]], ["X", [4, 5]],
  // Letters 3-5 (issue #37): new shapes built from strokes the first three already use (Γ = T's top
  // bar + L's left bar, ⊥ = L's bottom bar + T's middle bar, 7 = T's top bar + X's /). Only the
  // optional NEW_LETTERS stage shows them, to measure transfer; tones and reading use 0-2 only.
  ["Γ", [0, 2]], ["⊥", [1, 3]], ["7", [0, 4]]];
export const COLORS = [[1, 0.15, 0.15], [0.15, 1, 0.25], [0.25, 0.35, 1]];
export const TONES_HZ = [262, 392, 587];   // C4, G4, D5: one per letter / colour

export function glyph(strokes) {
  const g = new Float32Array(25);
  for (const s of strokes) for (const [r, c] of STROKE_CELLS[s]) g[r * 5 + c] = 1;
  return g;
}

export const STAGES = [
  { key: "walk", name: "Learn to walk", pass: 0.8,
    about: "Two legs, each forward or back. Pushing a forward leg moves it; pushing a back leg does nothing. Reward: distance covered." },
  { key: "grasp", name: "Find food and grasp it", pass: 0.75,
    about: "One object is in the room, and it is food, but only if the arm grasps it within reach. Walking is now automatic." },
  { key: "listen", name: "Listen", pass: 0.7,
    about: "Three objects. A tone plays: low = red, middle = green, high = blue. Only the colour it names is food; grasping another hurts." },
  { key: "read", name: "Read", pass: 0.6,
    about: "All objects are white with a letter on them: T, L or X. The tone names the letter; the fovea must read it." },
  { key: "write", name: "Write", pass: 0.8,
    about: "At the board, a tone plays. Draw its letter with two pen strokes: the same shapes it learned to read." },
];
// A sixth skill (issue #56), not in the default curriculum: at the board with no tone, the letter is
// shown on the fovea and the creature draws it. STAGES.push(COPY) adds it; sweep.mjs does, for arms
// marked copy, after loading a graduated five-stage save.
export const COPY = { key: "copy", name: "Copy", pass: 0.8,
  about: "At the board, no tone: a letter is shown on the fovea. Draw it with two pen strokes." };
// Transfer (issue #37), also optional: copy, but the letter shown is one of the three new ones
// (LETTERS 3-5). Learned after COPY it tests learning to learn: are new letters made of known
// strokes learned in fewer episodes than by a naive brain? test_brain.mjs and transfer.mjs measure it.
export const NEW_LETTERS = { key: "newletters", name: "Copy new letters", pass: 0.8,
  about: "At the board, no tone: one of three new letters (Γ, ⊥, 7), each made of strokes it already knows, is shown on the fovea. Draw it." };

// Reversal (issue #65), optional: the listen scene, but each tone names the next colour (low = green,
// middle = blue, high = red). Its scene summary is listen's, so only surprise can tell them apart.
export const REVERSE = { key: "reverse", name: "Listen, reversed", pass: 0.7,
  about: "Three coloured objects, as in listen, but the rule changed: low = green, middle = blue, high = red." };

// Inputs: retina, legs, cochlea, fovea, pen pad, at-board flag, then the fovea memory. The grid retina's
// extra rows (#94) come after that, so the first N_IN inputs mean the same with either retina.
const BOARD_IN = RAYS * 3 + 2 + 3 + 25 + 6, MEM0 = BOARD_IN + 1, FAN_IN = 8;
export const N_IN = MEM0 + 25;
// Grid retina (#94): rows of rays at these elevations (rad, top to bottom; the middle one is the 15-ray
// retina). Heights in arena units: the eye, the top of the walls and of the objects (as upright cylinders).
// The floor reads 0.1 grey, darker than the walls' 0.2; above the walls a ray sees nothing (0).
export const GRID = { rows: 5, elev: [0.35, 0.175, 0, -0.175, -0.35], eye: 0.45, wall: 1, obj: 0.75, floor: [0.1, 0.1, 0.1] };
// Where retina row r (0 = top), ray i, colour c sits in x: the eye-level row where the 15-ray retina always
// was, the grid's other rows after the fovea memory. rows = 1 is the 15-ray retina.
export function retinaIndex(rows, r, i, c) { const M = rows >> 1; return r === M ? i * 3 + c : N_IN + ((r < M ? r : r - 1) * RAYS + i) * 3 + c; }
// Game gains: tuning knobs so each stage learns in minutes, not measurements. A wrong grasp must
// cost more than a whole episode of step costs, or grabbing anything beats searching.
export const GAINS = { gamma: 0.96, lambda: 0.85, lrV: 0.05, lrP: 0.05, stepCost: 0.005, wrongCost: 0.6,
  hidden: 1000, maxSteps: 150, replay: 0.3, gate: 0.5, memory: 0.9,
  // Hippocampus (see class Hippocampus): every sleepEvery training episodes, replay sleepSize stored
  // transitions offline (0 = no sleep). Off by default: replay 0.1 with sleepEvery 20 passes as many
  // seeds, but greedy write in perform mode drops from 1.00 to about 0.65 (README "Sleep").
  // sleepActor also replays the actor: much faster, but it forgets more.
  memCap: 2048, sleepEvery: 0, sleepSize: 200, sleepActor: false,
  // Offline replay selector (#152). Uniform keeps the original RNG and behavior.
  // Other modes use observed TD-error priorities or terminal failure outcomes,
  // with inverse-probability correction. These are opt-in experimental arms.
  sleepSampler: "uniform", sleepPriorityAlpha: 0.6, sleepUniformMix: 0.2, sleepImportanceBeta: 1,
  // Divisor of lrP/lrV (blueprint v1.2 WP1). "legacy": 1 + running mean of |h|^2, so the per-weight
  // step shrinks as hidden width grows. "fixed": 1, the per-weight step is lr whatever the width.
  // "fanin": 1 + mean h^2 over the active (nonzero) features, so it tracks activity amplitude but
  // not the number of units. Opt-in; Brain World uses "legacy".
  stepNorm: "legacy",
  // k-winners-take-all on the hidden units (issue #82): keep only the kwta strongest, 0 = off.
  kwta: 0,
  // Timeouts of grasp, listen and read (issue #54, Pardo et al. 2018): 0 = treat as the task's end,
  // 1 = the same but sense the cut-off state first (RNG control), 2 = bootstrap from that state.
  // 2 passed 10/10 seeds vs the control's 9 but kept read lower, so it stays off (README "Timeouts").
  timeoutBootstrap: 0,
  // Innate orienting reflex (issue #83): a fixed, never-learned bias on the leg-push logits that
  // turns toward the brighter side of the retina, gain orient (0 = off). See README "Innate prior".
  orient: 0,
  // Perform mode only: skills that take the most likely action instead of sampling. Walk and write
  // gain from it; grasp, listen and read are searches, and a fixed policy turns the same way from
  // the same view forever (the best memoryless policy can be stochastic: Singh, Jaakkola and
  // Jordan 1994). See README "Perform mode".
  performGreedy: ["walk", "write", "copy", "newletters"],
  // Synaptic intelligence (issue #56; Zenke, Poole and Ganguli 2017): pull each actor and critic
  // synapse back toward its value at the last stage pass, in proportion to how much it did for the
  // stages so far. 0 = off: nothing is tracked, stage passes only re-anchor. Strengths of 1e-3 and
  // up stopped later stages learning; 1e-4 learned but forgot no less (README "Synaptic intelligence").
  si: 0,
  // Context slots (issue #60): the brain is never told the task. It keeps `slots` prototypes of
  // pooled scene summaries and picks the gate row whose prototype matches the scene so far on every
  // channel within `vigilance`, adaptive-resonance style (Carpenter and Grossberg 1987). A full
  // store reclaims a slot used fewer than `minUses` times before it merges two contexts.
  slots: 8, vigilance: 0.35, minUses: 20,
  // Jointed legs (issue #38): torque-driven hips with damped dynamics instead of two discrete leg
  // states (see World.limbs). Off by default; the page turns it on with ?legs=joints.
  joints: false, torque: 6, damping: 3,
  // Central pattern generator legs (issue #38, Ijspeert 2008): two phase oscillators locked in
  // antiphase swing the hips; actions only set each side's swing amplitude (see World.cpgStep).
  // Off by default; the page turns it on with ?legs=cpg. cpgRate is the phase advance per step
  // (rad), cpgDecay the share of a side's amplitude kept from one step to the next.
  cpg: false, cpgRate: 0.75 * Math.PI, cpgDecay: 0.5,
  // Surprise (issue #65, item 1): every slot keeps a fast (rate 0.2) and a slow (rate 0.01) running
  // mean of its episodes' mean squared TD error. When a slot used surpriseMin times or more has
  // fast > surprise x max(slow, 0.005), the scene may look the same but the rules have changed: the
  // brain switches to another slot that fits the scene, or founds one. 0 = off (only tracks).
  surprise: 0, surpriseMin: 100,
  // Noisy cues (issue #135): the chance that an episode's tone is replaced by a random one (it may
  // pick the right tone). 0 = off, and then no random number is drawn, so runs are unchanged.
  toneNoise: 0,
  // The retina a new World is born with (issue #94): "rays", 15 rays at eye level (the CI retina), or "grid",
  // GRID.rows rows of them fanned in elevation too. It changes the brain's size, so a save keeps its own.
  retina: "rays",
  // Learned sensory features (issue #65 item 4): Krotov and Hopfield's (2019) competing hidden units on the
  // drive weights of a share hebbShare of the visual units (see Brain.hebbian). hebb is the learning rate,
  // 0 = off (nothing is drawn or changes); hebbDelta pushes the runner-up away. Features learn during
  // World.develop (a critical period before the curriculum) and, with hebbOnline, all through training.
  hebb: 0, hebbShare: 0.5, hebbDelta: 0.4, hebbOnline: false };
export const SCENE = 5;   // scene-summary channels: luminance, chroma, sound, fovea letter, at the board
// The scene code each of the five v3 stages produces (walk, grasp, listen, read, write), for World.migrate.
const V3_CODES = [[0, 0, 0, 0, 0], [0, 1, 0, 0, 0], [0, 1, 1, 0, 0], [1, 0, 1, 1, 0], [0, 0, 1, 0, 1]];
const N_ACT = BODY.length + PEN.length;
const BODY_ACTS = [0, 1, 2, 3, 4], HABIT_ACTS = [0, 1, 4], PEN_ACTS = PEN.map((_, k) => BODY.length + k);
export const ACT_SETS = [BODY_ACTS, HABIT_ACTS, PEN_ACTS];

export class Brain {
  constructor(rand, retina = GAINS.retina) {
    this.rand = rand;
    const HIDDEN = this.hidden = GAINS.hidden, ROWS = this.rows = retina === "grid" ? GRID.rows : 1;
    this.nIn = N_IN + (ROWS - 1) * RAYS * 3;
    this.nH = this.nIn + HIDDEN;
    // Sparse random wiring, fixed and never learned. Each hidden unit is driven by one local patch
    // of a sense (a two-ray window of the retina, two by two rays on the grid retina, part of the fovea,
    // or the body: legs, pen pad),
    // and sound scales that drive up or down: gain modulation, as attention scales V4 responses and
    // eye position scales parietal ones. Gains are random, so which tone goes with which colour or
    // letter is left for learning to find. (An additive mix learned the tone task far too slowly.)
    const RET = RAYS * 3, LEGS = [RET, RET + 1], COCH = [RET + 2, RET + 3, RET + 4];
    const FOV0 = RET + 5, BODY_IN = [...LEGS, ...[0, 1, 2, 3, 4, 5, 6].map(k => FOV0 + 25 + k)];
    const FOVEA_IN = Array.from({ length: 25 }, (_, k) => FOV0 + k), MEM_IN = FOVEA_IN.map(i => i - FOV0 + MEM0);
    this.idx = new Int32Array(HIDDEN * FAN_IN);
    this.wIn = new Float32Array(HIDDEN * FAN_IN);
    this.bias = new Float32Array(HIDDEN);
    const pick = list => list[Math.floor(rand() * list.length)];
    for (let j = 0; j < HIDDEN; j++) {
      // The row draw happens only on the grid, so the 15-ray brain draws exactly what it always drew.
      const u = rand(), s = Math.floor(rand() * (RAYS - 1)), t = ROWS > 1 ? Math.floor(rand() * (ROWS - 1)) : 0, win = [];
      for (let r = t; r < t + Math.min(ROWS, 2); r++) for (const i of [s, s + 1]) for (let c = 0; c < 3; c++) win.push(retinaIndex(ROWS, r, i, c));
      const patch = u < 0.5 ? win
        : u < 0.72 ? FOVEA_IN : u < 0.85 ? MEM_IN : BODY_IN;
      for (let k = 0; k < FAN_IN; k++) {
        this.idx[j * FAN_IN + k] = k < 3 ? COCH[k] : pick(patch);
        this.wIn[j * FAN_IN + k] = (k < 3 ? 1.5 : 1) * gauss(rand);
      }
      this.bias[j] = -0.3 + 0.2 * gauss(rand);
    }
    // Task-context gating (a hypothesis-level model of prefrontal top-down gating; Masse, Grant and
    // Freedman 2018): each context slot switches off a fixed random share of the hidden units, so
    // each context mostly trains its own units and interferes less with the others. The raw senses
    // stay shared. gate[c * HIDDEN + j] = 1 if unit j is on in slot c. Which slot is in play is
    // inferred from the scene (infer), never given.
    this.gate = new Uint8Array(GAINS.slots * HIDDEN);
    for (let i = 0; i < this.gate.length; i++) this.gate[i] = rand() >= GAINS.gate ? 1 : 0;
    this.proto = new Float32Array(GAINS.slots * SCENE);   // each slot's prototype scene summary
    this.uses = new Int32Array(GAINS.slots);               // episodes committed to it; 0 = free
    // Surprise per slot (#65): fast and slow running means of each episode's mean squared TD error,
    // and the slot that surprise last chose (-1 = none), which infer prefers while the scene fits it.
    this.fast = new Float32Array(GAINS.slots); this.slow = new Float32Array(GAINS.slots); this.active = -1;
    this.epS = 0; this.epN = 0;
    this.v = new Float32Array(this.nH);           // critic
    this.P = new Float32Array(N_ACT * this.nH);   // actor
    this.ev = new Float32Array(this.nH);
    this.eP = new Float32Array(N_ACT * this.nH);
    // Per synapse of P and v: omega, this stage's path integral of learning (sum of dw^2 / lr);
    // Omega, its importance summed over passed stages; anchor, its value at the last pass.
    this.syn = { P: syn(this.P), v: syn(this.v) };
    this.dopamine = 0; this.pi = new Float32Array(N_ACT);
    this.learning = true;   // false = perform mode: act and compute dopamine, change no weight
    this.greedy = false;    // argmax instead of sampling; only set with learning off
  }

  encode(x, slot) {
    const h = new Float32Array(this.nH), gate = slot * this.hidden, nIn = this.nIn;
    h.set(x);
    let on = 0;
    for (let j = 0; j < this.hidden; j++) {
      if (!this.gate[gate + j]) continue;
      let gain = 1, drive = this.bias[j];   // the first three inputs are the cochlea bands
      for (let k = 0; k < FAN_IN; k++) {
        const v = this.wIn[j * FAN_IN + k] * x[this.idx[j * FAN_IN + k]];
        if (k < 3) gain += v; else drive += v;
      }
      if (drive > 0 && gain > 0) { h[nIn + j] = drive * gain; on++; }
    }
    if (GAINS.kwta && on > GAINS.kwta) {
      const hid = h.subarray(nIn), cut = hid.filter(v => v > 0).sort()[on - GAINS.kwta];   // typed-array sort is numeric
      for (let j = 0; j < this.hidden; j++) if (hid[j] < cut) hid[j] = 0;
      on = GAINS.kwta;
    }
    this.nActive = (this.nActive || 0) + on; this.nEncode = (this.nEncode || 0) + 1;   // sweep.mjs reports the mean
    return h;
  }

  match(z) {   // best: nearest used slot within vigilance on every channel; free; rare: least used under minUses; near: nearest used
    const m = { best: -1, free: -1, rare: -1, near: -1 };
    let bd = Infinity, nd = Infinity;
    for (let c = 0; c < GAINS.slots; c++) {
      if (!this.uses[c]) { if (m.free < 0) m.free = c; continue; }
      let d = 0, far = 0;
      for (let k = 0; k < SCENE; k++) { const e = Math.abs(z[k] - this.proto[c * SCENE + k]); d += e; if (e > far) far = e; }
      if (far <= GAINS.vigilance && d < bd) { bd = d; m.best = c; }
      if (d < nd) { nd = d; m.near = c; }
      if (this.uses[c] < GAINS.minUses && (m.rare < 0 || this.uses[c] < this.uses[m.rare])) m.rare = c;
    }
    return m;
  }

  fits(c, z) {   // slot c is in use and its prototype is within vigilance of z on every channel
    if (c < 0 || !this.uses[c]) return false;
    for (let k = 0; k < SCENE; k++) if (Math.abs(z[k] - this.proto[c * SCENE + k]) > GAINS.vigilance) return false;
    return true;
  }

  infer(z) {   // the slot for scene summary z; changes nothing
    if (GAINS.surprise && this.fits(this.active, z)) return this.active;   // surprise chose it among look-alikes
    const m = this.match(z);
    return m.best >= 0 ? m.best : m.free >= 0 ? m.free : m.near;
  }

  // End of a training episode: z joins its slot's prototype or founds a new one. With surprise on,
  // the slot it played in (slot) is the one it joins whenever that slot fits z.
  commit(z, slot = -1) {
    if (!this.learning) return;
    const m = this.match(z);
    let c = m.best >= 0 ? m.best : m.free >= 0 ? m.free : m.rare >= 0 ? m.rare : m.near;
    if (GAINS.surprise && this.fits(slot, z)) c = slot;
    if (c !== m.best && c === m.rare) this.uses[c] = 0;   // reclaim a rarely used slot
    for (let k = 0; k < SCENE; k++) {
      const i = c * SCENE + k;
      this.proto[i] = this.uses[c] ? this.proto[i] + 0.05 * (z[k] - this.proto[i]) : z[k];
    }
    this.uses[c]++;
    this.surprised(c, z);
  }

  // Surprise (#65): track slot c's surprise; with GAINS.surprise on, leave it when it stays high.
  // Latent-cause inference in the spirit of Gershman, Blei and Niv (2010): an outcome the current
  // context keeps failing to predict is evidence of a new context, even when the scene looks the same.
  surprised(c, z) {
    const s = this.epN ? this.epS / this.epN : 0;
    this.epS = 0; this.epN = 0;
    if (this.uses[c] === 1) { this.fast[c] = this.slow[c] = s; return; }
    this.fast[c] += 0.2 * (s - this.fast[c]);
    this.slow[c] += 0.01 * (s - this.slow[c]);
    if (!GAINS.surprise || this.uses[c] < GAINS.surpriseMin) return;   // a young slot is still learning
    if (this.fast[c] <= GAINS.surprise * Math.max(this.slow[c], 0.005)) { this.active = c; return; }
    // It stays surprised here: go to the look-alike slot it was usually least surprised in, or found one.
    let next = -1;
    for (let k = 0; k < GAINS.slots; k++)
      if (k !== c && this.fits(k, z) && (next < 0 || this.slow[k] < this.slow[next])) next = k;
    if (next < 0) {
      const m = this.match(z);
      next = m.free >= 0 ? m.free : m.rare;
      if (next < 0) return;   // no room: stay
      for (let k = 0; k < SCENE; k++) this.proto[next * SCENE + k] = z[k];
      this.uses[next] = 1; this.fast[next] = this.slow[next] = this.slow[c];
    }
    this.fast[next] = this.slow[next];   // a fresh start for the slot it moves to
    this.active = next;
  }

  // Learned features (#65 item 4): competing hidden units (Krotov and Hopfield 2019) with p = 2, a local,
  // backprop-free rule, on the drive weights w (the five non-cochlea inputs) of the learning units. Units
  // that read the same window compete: the one with the largest input current w.v moves toward its input v,
  // w += hebb (v - (w.v) w / |w|^2), and the runner-up moves away by -hebbDelta times that. Then |w| goes
  // back to its value at birth, the sphere the rule converges to, so drive keeps the random weights' scale.
  // A group learns only when its winner is driven (current > 0). The cochlea's gain weights never change.
  hebbian(x) {
    for (const pool of this.pools ??= this.hebbPools()) {
      let a = -1, b = -1, ia = -Infinity, ib = -Infinity;
      for (const j of pool) {
        let I = 0;
        for (let k = 3; k < FAN_IN; k++) I += this.wIn[j * FAN_IN + k] * x[this.idx[j * FAN_IN + k]];
        if (I > ia) { b = a; ib = ia; a = j; ia = I; } else if (I > ib) { b = j; ib = I; }
      }
      if (!(ia > 0)) continue;
      this.compete(a, 1, x);
      if (b >= 0) this.compete(b, -GAINS.hebbDelta, x);
    }
  }

  compete(j, g, x) {   // one step of the rule for unit j with activation g, then back onto its sphere
    const w = this.wIn, o = j * FAN_IN, v = k => x[this.idx[o + k]];
    let r2 = 0, wv = 0, n2 = 0;
    for (let k = 3; k < FAN_IN; k++) { r2 += w[o + k] * w[o + k]; wv += w[o + k] * v(k); }
    for (let k = 3; k < FAN_IN; k++) { w[o + k] += GAINS.hebb * g * (v(k) - wv * w[o + k] / r2); n2 += w[o + k] * w[o + k]; }
    const s = Math.sqrt(r2 / n2);
    for (let k = 3; k < FAN_IN; k++) w[o + k] *= s;
  }

  // The learning units, grouped by what they read: the fovea, the fovea memory, or one retina window (keyed
  // by its top-left ray). A private stream picks them, a share hebbShare of the units, and the groups come
  // from idx, so a loaded brain learns the same units and the brain's own random draws are untouched.
  hebbPools() {
    const pick = rng(0x4EBB), groups = new Map(), F = RAYS * 3 + 5, M = this.rows >> 1;
    const where = i => {   // [row, ray] of a retina input (the inverse of retinaIndex), null for any other input
      if (i < RAYS * 3) return [M, i / 3 | 0];
      if (i < N_IN) return null;
      const r = (i - N_IN) / (RAYS * 3) | 0;
      return [r < M ? r : r + 1, (i - N_IN) % (RAYS * 3) / 3 | 0];
    };
    for (let j = 0; j < this.hidden; j++) {
      if (pick() >= GAINS.hebbShare) continue;   // drawn for every unit, so a share picks the same units in any brain
      const ins = Array.from(this.idx.subarray(j * FAN_IN + 3, (j + 1) * FAN_IN)), at = ins.map(where);
      const key = ins.every(i => i >= F && i < F + 25) ? "fovea" : ins.every(i => i >= MEM0 && i < MEM0 + 25) ? "memory"
        : at.every(Boolean) ? `${Math.min(...at.map(p => p[0]))},${Math.min(...at.map(p => p[1]))}` : null;
      if (key === null) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(j);
    }
    return [...groups.values()];
  }

  value(h) { let s = 0; for (let i = 0; i < this.nH; i++) s += this.v[i] * h[i]; return s; }

  policy(h, allowed, pi) {   // softmax over the allowed actions, written into pi (others 0)
    pi.fill(0);
    const turn = GAINS.orient ? GAINS.orient * orient(h) : 0;   // push left leg = turn left
    let mx = -Infinity;
    for (const a of allowed) {
      let s = a === 0 ? turn : a === 1 ? -turn : 0; const row = a * this.nH;
      for (let i = 0; i < this.nH; i++) s += this.P[row + i] * h[i];
      pi[a] = s; if (s > mx) mx = s;
    }
    let z = 0;
    for (const a of allowed) { pi[a] = Math.exp(pi[a] - mx); z += pi[a]; }
    for (const a of allowed) pi[a] /= z;
    return pi;
  }

  act(h, allowed) {   // sample from the policy; also lays down eligibility traces
    const pi = this.policy(h, allowed, this.pi);
    let u = this.rand(), choice = allowed[allowed.length - 1];
    for (const a of allowed) { u -= pi[a]; if (u <= 0) { choice = a; break; } }
    if (this.greedy) for (const a of allowed) if (pi[a] > pi[choice]) choice = a;
    this.h = h;
    if (!this.learning) return choice;
    const d = GAINS.gamma * GAINS.lambda;
    for (let i = 0; i < this.nH; i++) this.ev[i] = d * this.ev[i] + h[i];
    for (let a = 0; a < N_ACT; a++) {
      const g = allowed.includes(a) ? (a === choice) - pi[a] : 0, row = a * this.nH;
      for (let i = 0; i < this.nH; i++) this.eP[row + i] = d * this.eP[row + i] + g * h[i];
    }
    return choice;
  }

  learn(r, hNext, end = !hNext) {   // hNext null = episode over; end with hNext = cut off by a time limit
    const delta = r + (hNext ? GAINS.gamma * this.value(hNext) : 0) - this.value(this.h);
    this.dopamine = delta;   // still computed in perform mode, so the panel shows surprise
    if (!this.learning) return;
    this.epS += delta * delta; this.epN++;   // this episode's surprise, for its slot (#65)
    // Step size over a running mean of |h|^2, not the current |h|^2: the trace holds past states,
    // and a small current one would blow the step up (it made the critic diverge).
    let hh = 0; for (let i = 0; i < this.nH; i++) hh += this.h[i] * this.h[i];
    this.hh = this.hh ? 0.99 * this.hh + 0.01 * hh : hh;
    const norm = this.stepDivisor(this.h);
    const av = GAINS.lrV / norm, ap = GAINS.lrP / norm;
    this.update(this.v, this.ev, av, delta, this.syn.v);
    this.update(this.P, this.eP, ap, delta, this.syn.P);
    if (end) { this.ev.fill(0); this.eP.fill(0); }
  }

  // What learn() and sleep() divide lrP and lrV by (GAINS.stepNorm). h: the features being updated.
  stepDivisor(h) {
    const mode = GAINS.stepNorm;
    if (mode === "legacy") return 1 + (this.hh || 0);
    if (mode === "fixed") return 1;
    if (mode === "fanin") {
      let s = 0, n = 0;
      for (let i = 0; i < h.length; i++) if (h[i] !== 0) { s += h[i] * h[i]; n++; }
      return 1 + (n ? s / n : 0);
    }
    throw new Error(`unknown GAINS.stepNorm: ${mode}`);
  }

  // w += a * delta * e (trace x dopamine). With GAINS.si on, also add dw^2 / a to omega and pull w
  // toward its anchor by si * a * Omega, capped at the whole way so a large Omega cannot overshoot.
  update(w, e, a, delta, s) {
    if (!GAINS.si) { for (let i = 0; i < w.length; i++) w[i] += a * delta * e[i]; return; }
    const { omega, Omega, anchor } = s;
    for (let i = 0; i < w.length; i++) {
      const dw = a * delta * e[i];
      omega[i] += dw * dw / a;
      w[i] += dw - Math.min(1, GAINS.si * a * Omega[i]) * (w[i] - anchor[i]);
    }
  }

  // A stage has just passed: what each synapse did for it becomes importance, and its current value
  // the new anchor. The consolidation step of SI; synaptic tagging and capture (Frey and Morris
  // 1997) is the established biology it echoes, SI-like importance in real synapses a hypothesis.
  // With SI off it only re-anchors, so SI switched on later (or after loading) measures from there.
  consolidate() {
    if (!this.learning) return;
    for (const k of ["P", "v"]) {
      const w = this[k], { omega, Omega, anchor } = this.syn[k];
      if (!GAINS.si) { anchor.set(w); continue; }
      for (let i = 0; i < w.length; i++) { const d = w[i] - anchor[i]; Omega[i] += omega[i] / (d * d + 1e-3); anchor[i] = w[i]; }
      omega.fill(0);
    }
  }

  // Sleep: replay n stored transitions offline. TD(0) on the critic; with GAINS.sleepActor also a
  // policy-gradient step on the actor, over the action set stored with the transition and weighted
  // by rho = min(1, pi_now / pi_then) (truncated importance weight, as in Retrace: Munos et al.
  // 2016), because the policy has changed since the step was lived. The live traces are untouched.
  sleep(mem, n, rand) {
    const perSample = GAINS.stepNorm === "fanin";
    let norm = perSample ? 1 : this.stepDivisor(null), av = GAINS.lrV / norm, ap = GAINS.lrP / norm;
    const pi = new Float32Array(N_ACT);
    for (let k = 0; k < n; k++) {
      const draw = GAINS.sleepSampler === "uniform" ? { index: mem.sample(rand), importance: 1 }
        : mem.sampleWeighted(rand, GAINS.sleepSampler);
      const e = draw.index;
      if (e < 0) return;
      const h = this.encode(mem.sense(e), mem.slot[e]), nx = mem.next(e);
      if (perSample) { norm = this.stepDivisor(h); av = GAINS.lrV / norm; ap = GAINS.lrP / norm; }
      const delta = mem.r[e] + (nx >= 0 ? GAINS.gamma * this.value(this.encode(mem.sense(nx), mem.slot[nx])) : 0) - this.value(h);
      // Refresh stale TD priorities after sampling. Inverse-probability
      // weighting corrects replay selection bias; actor off-policy correction
      // below handles a separate issue (behavior vs current action policy).
      mem.setPriority(e, delta);
      const corrected = delta * draw.importance;
      for (let i = 0; i < this.nH; i++) this.v[i] += av * corrected * h[i];
      if (!GAINS.sleepActor) continue;
      const allowed = ACT_SETS[mem.set[e]], a = mem.a[e];
      this.policy(h, allowed, pi);
      const g = ap * corrected * (pi[a] < mem.mu[e] ? pi[a] / mem.mu[e] : 1);   // mu can underflow to 0
      for (const b of allowed) {
        const gb = g * ((b === a) - pi[b]), row = b * this.nH;
        for (let i = 0; i < this.nH; i++) this.P[row + i] += gb * h[i];
      }
    }
  }
}

// Hippocampus-like episodic store: every training step is written once, as it happens (one-shot),
// and sleep replays a sample of it offline to the slow actor-critic (complementary learning
// systems: McClelland, McNaughton and O'Reilly 1995; sleep replay: Wilson and McNaughton 1994).
// A ring buffer of the last CAP transitions. Senses are quantised to bytes (step 1/200).
// end: 0 = the episode went on, 1 = terminal, 2 = cut by the time limit (never replayed: its
// target is ambiguous, #54). A transition is replayed only if it is terminal or its true successor
// (same episode, already stored) is still in the buffer.
export class Hippocampus {
  constructor(cap = GAINS.memCap, nIn = N_IN) {   // nIn: the brain's number of inputs (more on the grid retina)
    this.cap = cap; this.nIn = nIn; this.n = 0; this.head = 0; this.epId = 0;
    this.x = new Uint8ClampedArray(cap * nIn);   // clamps to [-0.05, 1.225]; senses stay in [-0.025, 1.025]
    this.slot = new Uint8Array(cap); this.a = new Uint8Array(cap); this.set = new Uint8Array(cap);
    this.end = new Uint8Array(cap); this.r = new Float32Array(cap); this.mu = new Float32Array(cap);
    this.ep = new Int32Array(cap);
    this.priority = new Float32Array(cap); // |live or replay TD error|, refreshed on sampled steps
    this.failed = new Uint8Array(cap);     // observed terminal failure, not a hidden goal label
  }

  store(x, slot, a, set, r, mu, end, failed = false) {
    const e = this.head, o = e * this.nIn;
    for (let k = 0; k < this.nIn; k++) this.x[o + k] = (x[k] + 0.05) * 200;   // Uint8ClampedArray rounds and clamps
    this.slot[e] = slot; this.a[e] = a; this.set[e] = set; this.r[e] = r; this.mu[e] = mu; this.end[e] = end;
    this.ep[e] = this.epId;
    this.priority[e] = Math.max(0.001, Math.min(10000, Math.abs(r)));
    this.failed[e] = end === 1 && failed ? 1 : 0;
    this.head = (e + 1) % this.cap; this.n = Math.min(this.n + 1, this.cap);
  }

  setPriority(e, delta) {
    // Clip outliers; a newly observed transition is never unsampleable.
    this.priority[e] = Number.isFinite(delta)
      ? Math.max(0.001, Math.min(10000, Math.abs(delta))) : 1;
  }

  sense(e) {
    const x = new Float32Array(this.nIn), o = e * this.nIn;
    for (let k = 0; k < this.nIn; k++) x[k] = this.x[o + k] / 200 - 0.05;
    return x;
  }

  next(e) {   // index of the stored successor, or -1 (terminal, cut, or not stored)
    if (this.end[e] !== 0) return -1;
    const j = (e + 1) % this.cap;
    return j !== this.head && j < this.n && this.ep[j] === this.ep[e] ? j : -1;
  }

  sample(rand) {   // a uniformly drawn replayable transition, or -1
    for (let t = 0; t < 50 && this.n; t++) {
      const e = Math.floor(rand() * this.n);
      if (this.end[e] === 1 || this.next(e) >= 0) return e;
    }
    return -1;
  }

  // Exact normalized sampling distribution over *eligible* stored transitions.
  // Terminal steps or steps whose true successor remains are eligible; timeout
  // cuts and wrapped-away successors are never eligible. Default uniform replay
  // above deliberately keeps its historical rejection-sampling RNG behavior.
  // Importance = (p_min / p_drawn)^beta: proportional to 1/p^beta,
  // normalized so the largest weight is 1 (a global learning-rate factor).
  sampleWeighted(rand, mode = GAINS.sleepSampler, {
    alpha = GAINS.sleepPriorityAlpha, mix = GAINS.sleepUniformMix, beta = GAINS.sleepImportanceBeta,
  } = {}) {
    if (!["uniform", "td", "td-mix", "td-shuffle", "failure"].includes(mode)
      || !Number.isFinite(alpha) || alpha < 0 || alpha > 1
      || !Number.isFinite(mix) || mix < 0 || mix > 1
      || !Number.isFinite(beta) || beta < 0 || beta > 1) {
      throw new Error("invalid sleep replay sampler or hyperparameters");
    }
    const eligible = [];
    for (let e = 0; e < this.n; e++) {
      if (this.end[e] === 1 || this.next(e) >= 0) eligible.push(e);
    }
    const n = eligible.length;
    if (!n) return { index: -1, probability: 0, importance: 0, eligible: 0 };
    const probs = new Float64Array(n);
    if (mode === "td" || mode === "td-mix" || mode === "td-shuffle") {
      let total = 0;
      // Fixed, seeded Fisher-Yates permutation of eligible *indices*, independent
      // of the environment RNG. This is a priority-label negative control, not
      // a new replay learning strategy. Reconstruct identically after save/load.
      if (mode === "td-shuffle" && (!this._shuffle || this._shuffle.length !== n)) {
        this._shuffle = Array.from({ length: n }, (_, i) => i);
        let state = (0x9e3779b9 ^ n) >>> 0;
        for (let i = n - 1; i > 0; i--) {
          state = Math.imul(state ^ (state >>> 16), 0x45d9f3b) >>> 0;
          const j = state % (i + 1);
          [this._shuffle[i], this._shuffle[j]] = [this._shuffle[j], this._shuffle[i]];
        }
      }
      for (let i = 0; i < n; i++) {
        const source = mode === "td-shuffle" ? eligible[this._shuffle[i]] : eligible[i];
        probs[i] = Math.pow(Math.max(0.001, this.priority[source]), alpha);
        total += probs[i];
      }
      const uniform = mode === "td-mix" ? mix : 0;
      for (let i = 0; i < n; i++) probs[i] = (1 - uniform) * probs[i] / total + uniform / n;
    } else if (mode === "failure") {
      const nf = eligible.reduce((count, e) => count + this.failed[e], 0);
      for (let i = 0; i < n; i++) {
        probs[i] = !nf || nf === n ? 1 / n
          : this.failed[eligible[i]] ? 0.5 / nf : 0.5 / (n - nf);
      }
    } else {
      probs.fill(1 / n);
    }
    let minimum = Infinity, cumulative = 0, chosen = n - 1;
    const draw = rand();
    for (let i = 0; i < n; i++) {
      minimum = Math.min(minimum, probs[i]);
      cumulative += probs[i];
      if (draw < cumulative && chosen === n - 1) chosen = i;
    }
    // If rounding leaves draw just above the total, use the last eligible row.
    const probability = probs[chosen];
    return { index: eligible[chosen], probability,
      importance: Math.pow(minimum / probability, beta), eligible: n };
  }

  // Saved as it was at `at` = {head, n, epId}, the start of the current episode: a loaded world
  // plays that episode again and stores its steps again.
  toJSON(at) {
    const KEYS = ["x", "slot", "a", "set", "end", "r", "mu", "ep", "priority", "failed"], o = { cap: this.cap, ...at };
    for (const k of KEYS) o[k] = toB64(this[k]);
    return o;
  }

  static fromJSON(o, nIn = N_IN) {   // null if o is not a valid store of this brain's shape
    const m = new Hippocampus(GAINS.memCap, nIn);
    if (!o || o.cap !== m.cap || ![o.head, o.n, o.epId].every(Number.isInteger) || o.n < 0 || o.n > m.cap
      || o.head < 0 || o.head >= m.cap || (o.n < m.cap && o.head !== o.n)) return null;
    for (const k of ["x", "slot", "a", "set", "end", "r", "mu", "ep"]) {
      let arr;
      try { arr = fromB64(o[k], m[k].constructor); } catch { return null; }
      if (arr.length !== m[k].length) return null;
      m[k] = arr;
    }
    // v3-v5 archives have no replay priorities or terminal outcome flags.
    // Initialize unknown old priorities uniformly and do not invent failures.
    m.priority.fill(1);
    for (const key of ["priority", "failed"]) {
      if (o[key] === undefined) continue;
      try {
        const array = fromB64(o[key], m[key].constructor);
        if (array.length !== m[key].length) return null;
        m[key] = array;
      } catch { return null; }
    }
    for (let e = 0; e < o.n; e++)
      if (m.slot[e] >= GAINS.slots || m.set[e] >= ACT_SETS.length || !ACT_SETS[m.set[e]].includes(m.a[e]) || m.end[e] > 2
        || !Number.isFinite(m.r[e]) || !(m.mu[e] >= 0 && m.mu[e] <= 1)
        || !Number.isFinite(m.priority[e]) || m.priority[e] <= 0 || m.failed[e] > 1
        || (m.failed[e] && m.end[e] !== 1)) return null;
    Object.assign(m, { head: o.head, n: o.n, epId: o.epId });
    return m;
  }
}

function toB64(a) {
  const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = "";
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
}
function fromB64(s, Type) {
  const bin = atob(s), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  if (u.length % Type.BYTES_PER_ELEMENT) throw new Error("bad length");
  return new Type(u.buffer);
}

// Left minus right object salience on the retina (h starts with the senses). A wall reads at most
// 0.2 in every channel, so max(r, g, b) - 0.2 > 0 only for an object; rays past the middle look left.
export function orient(x) {
  let t = 0;
  for (let i = 0; i < RAYS; i++) {
    const s = Math.max(x[i * 3], x[i * 3 + 1], x[i * 3 + 2]) - 0.2;
    if (s > 0) t += Math.sign(i - (RAYS - 1) / 2) * s;
  }
  return t;
}

// One step's scene, thresholded to 0/1 per channel: something white (luminance), something coloured
// (chroma), a tone, a letter on the fovea, the board. Walls read 0.2 grey, so they set neither.
// ponytail: the thresholds were picked knowing the five scenes; a continuous z is the A/B to run.
export function scene(x) {
  let lum = 0, chr = 0;
  for (let i = 0; i < RAYS; i++) {
    const r = x[i * 3], g = x[i * 3 + 1], b = x[i * 3 + 2], lo = Math.min(r, g, b);
    lum = Math.max(lum, lo); chr = Math.max(chr, Math.max(r, g, b) - lo);
  }
  const C = RAYS * 3 + 2, F = RAYS * 3 + 5;
  return [lum > 0.3, chr > 0.1, Math.max(x[C], x[C + 1], x[C + 2]) > 0.5,
    x.subarray(F, F + 25).some(v => v > 0.1), x[BOARD_IN] > 0.5].map(Number);
}

const SYN = ["omega", "Omega", "anchor"];
function syn(w) { return { omega: new Float32Array(w.length), Omega: new Float32Array(w.length), anchor: Float32Array.from(w) }; }
const mapSyn = (s, f) => ({ P: Object.fromEntries(SYN.map(k => [k, f(s.P[k])])), v: Object.fromEntries(SYN.map(k => [k, f(s.v[k])])) });

function gauss(rand) { return Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand()); }

export class World {
  constructor(seed = 1, retina = GAINS.retina, scaffold = "curriculum") {
    if (retina !== "rays" && retina !== "grid") throw new Error(`unknown retina "${retina}": use "rays" or "grid"`);
    if (!["curriculum", "unscaffolded"].includes(scaffold)) throw new Error(`unknown scaffold "${scaffold}"`);
    // Experimental environment intervention. "curriculum" preserves legacy behaviour.
    // "unscaffolded" never grants automatic leg resets or narrows the body's actions by stage.
    // The pen/board scene remains an explicit environmental scaffold in BOTH arms.
    this.scaffold = scaffold;
    this.rand = rng(seed);
    this.brain = new Brain(this.rand, retina);
    this.hippo = new Hippocampus(GAINS.memCap, this.brain.nIn);
    this.stage = 0; this.playing = 0; this.episode = 0; this.log = []; this.graduated = false;
    this.windows = STAGES.map(() => []);   // last 50 outcomes per stage
    this.passedAt = [];   // the episode count at which each stage passed (#98); a hole where unknown
    this.events = [];   // for the UI: {type: "tone"|"grasp"|"stroke"|"stage"|"graduated", ...}
    this.roomFilter = null;   // held-out splits (#105), see reset
    this.task = -1; this.perf = { n: 0, ok: 0, scene: {} };   // perform mode: the locked skill (STAGES.length = any), and its score
    // A small model card that travels with the save (#55, Mitchell et al. 2019): birth facts once,
    // one row per save. A caller may add more birth facts (sweep.mjs adds the git commit).
    this.meta = { seed: seed >>> 0, created: new Date().toISOString(), gains: JSON.parse(JSON.stringify(GAINS)), saves: [] };
    this.reset();
  }

  // The stage being trained is `stage`; the episode being played is `playing`, which is an earlier
  // stage on review episodes (see finish).
  get mode() { return STAGES[this.playing].key; }
  get window() { return this.windows[this.stage]; }

  // Expose the historical developmental shortcut instead of silently treating it as learned.
  bodyScaffoldActive() { return this.scaffold === "curriculum" && (this.stage > 0 || this.graduated); }
  actionSetIndex() { return this.board ? 2 : this.bodyScaffoldActive() ? 1 : 0; }

  reset() {
    // Free play (perform "any"): a random scene each episode; the brain must find its skill itself.
    if (this.task === STAGES.length) {
      this.playing = Math.floor(this.rand() * STAGES.length);
      this.brain.greedy = GAINS.performGreedy.includes(this.mode);
    }
    const R = this.rand, m = this.mode;
    this.board = m === "write" || m === "copy" || m === "newletters";   // the world puts the creature at the board: a fact about the scene
    this.episodeRand = R.state;   // a saved brain restarts the episode it was saved in from here
    const H = this.hippo;
    this.memAt = { head: H.head, n: H.n, epId: H.epId++ };   // and its episodic store from here
    // Held-out splits (#105): roomFilter(pos), if set, must accept the target object's position, or the
    // room is drawn again. Not saved; null (the default) draws exactly as before.
    do {
      this.pos = [ARENA / 2 + (R() - 0.5) * 2, ARENA / 2 + (R() - 0.5) * 2];
      this.heading = R() * 2 * Math.PI;
      this.legs = [1, 1];   // 1 = forward (ready to push), 0 = back
      this.hip = [1, 1]; this.omega = [0, 0];   // jointed legs only (GAINS.joints): hip angles and velocities
      this.phase = 0; this.amp = [0, 0];        // CPG legs only (GAINS.cpg): oscillator phase, swing amplitudes
      if (GAINS.cpg) { this.hip = [0, 0]; this.legs = [0.5, 0.5]; }   // at rest, both hips upright
      this.t = 0; this.dist = 0; this.held = -1; this.pad = []; this.ret = 0; this.memory = new Float32Array(25);
      this.z = new Float32Array(SCENE);   // the scene summary so far: running max of scene(x), see sense
      this.objects = [];
      // The grasp stage has one object of a random colour, so it teaches "approach and grasp", not
      // "red is food": a colour habit there made the listen stage perseverate on red.
      const count = m === "walk" || this.board || this.lesson ? 0 : m === "grasp" ? 1 : 3;
      const pick = Math.floor(R() * 3);
      while (this.objects.length < count) {
        const p = [0.8 + R() * (ARENA - 1.6), 0.8 + R() * (ARENA - 1.6)];
        if (Math.hypot(p[0] - this.pos[0], p[1] - this.pos[1]) < 2) continue;
        if (this.objects.some(o => Math.hypot(o.pos[0] - p[0], o.pos[1] - p[1]) < 1.6)) continue;
        const i = this.objects.length;
        this.objects.push({ pos: p, color: m === "read" ? [1, 1, 1] : COLORS[count === 1 ? pick : i], letter: m === "read" ? i : -1 });
      }
      this.target = m === "grasp" ? 0 : Math.floor(R() * 3);
    } while (this.roomFilter && this.objects.length && !this.roomFilter(this.objects[this.target].pos));
    this.tone = m === "listen" || m === "read" || m === "write" ? this.target : m === "reverse" ? (this.target + 2) % 3 : -1;
    if (GAINS.toneNoise && this.tone >= 0 && R() < GAINS.toneNoise) this.tone = Math.floor(R() * 3);
    this.shown = m === "copy" ? this.target : m === "newletters" ? 3 + this.target : -1;   // the letter held up at the board
    if (this.lesson) {   // teach mode: the viewer's room and tone; the tone names the first object that matches it
      const L = this.lesson, near = () => this.objects.some(o => Math.hypot(o.pos[0] - this.pos[0], o.pos[1] - this.pos[1]) < 1);
      this.objects = L.objects.map(o => ({ pos: [...o.pos], color: o.letter >= 0 ? [1, 1, 1] : COLORS[o.color], letter: o.letter }));
      for (let k = 0; k < 50 && near(); k++) this.pos = [0.5 + R() * (ARENA - 1), 0.5 + R() * (ARENA - 1)];
      this.tone = L.tone;
      this.target = L.tone < 0 ? -1 : L.objects.findIndex(o => o.letter === L.tone || o.color === L.tone);
    }
    if (this.tone >= 0) this.events.push({ type: "tone", tone: this.tone });
    this.x = this.sense();
    this.h = this.brain.encode(this.x, this.slot = this.context());
  }

  // The context slot comes from what the senses have shown this episode, not from the task.
  context() { return this.brain.infer(this.z); }

  sense() {
    const x = new Float32Array(this.brain.nIn), R = this.rand, rows = this.brain.rows, M = rows >> 1, ROW = RAYS * 3;
    this.retina = new Float32Array(rows * ROW); this.fovea = new Float32Array(25);   // row by row, top first
    if (!this.board) {
      for (let i = 0; i < RAYS; i++) {
        const a = this.heading + FOV * (i / (RAYS - 1) - 0.5), dx = Math.cos(a), dy = Math.sin(a);
        const wall = this.wallDist(dx, dy);
        let best = wall, hit = null;
        for (const o of this.objects) {
          const t = rayCircle(this.pos, dx, dy, o.pos, OBJ_R);
          if (t !== null && t < best) { best = t; hit = o; }
        }
        const near = 1 / (1 + 0.35 * best), col = hit ? hit.color : [0.2, 0.2, 0.2];
        for (let c = 0; c < 3; c++) this.retina[M * ROW + i * 3 + c] = col[c] * near;
        // Grid retina (#94): the same ray tilted by elev[r] is at height eye + d tan(elev) after d. It sees the
        // nearest object if that height is within it, else the floor if it comes down first, else the wall if
        // below its top, else nothing. Only the nearest object can be hit: the eye is below every object's top,
        // so a ray that passes over or under (into the floor before) the nearest one does so for the rest too.
        for (let r = 0; r < rows; r++) {
          if (r === M) continue;
          const s = Math.tan(GRID.elev[r]), z = d => GRID.eye + s * d, floor = s < 0 ? -GRID.eye / s : Infinity;
          const [d, see] = hit && z(best) >= 0 && z(best) <= GRID.obj ? [best, hit.color]
            : floor < wall ? [floor, GRID.floor] : z(wall) <= GRID.wall ? [wall, [0.2, 0.2, 0.2]] : [0, [0, 0, 0]];
          for (let c = 0; c < 3; c++) this.retina[r * ROW + i * 3 + c] = see[c] / (1 + 0.35 * d);
        }
      }
      // Fovea: the sharp centre of the eye resolves the letter on the nearest object in a
      // narrow central cone; the coarse retina above cannot.
      let fd = Infinity; this.fixated = -1;
      this.objects.forEach((o, i) => {
        const dx = o.pos[0] - this.pos[0], dy = o.pos[1] - this.pos[1], d = Math.hypot(dx, dy);
        if (Math.abs(angleDiff(Math.atan2(dy, dx), this.heading)) < FOVEA + OBJ_R / d && d < fd) { fd = d; this.fixated = i; }
      });
      const o = this.objects[this.fixated];
      if (o && o.letter >= 0) {
        const g = glyph(LETTERS[o.letter][1]), near = 1 / (1 + 0.35 * fd);
        for (let k = 0; k < 25; k++) this.fovea[k] = g[k] * near;
      }
    } else if (this.shown >= 0) this.fovea.set(glyph(LETTERS[this.shown][1]));
    // Fovea memory: a decaying trace of the last letter seen, so it can still hold the letter a
    // few steps after the gaze has moved on (persistent activity, as in prefrontal working memory).
    // Each leg push turns 0.3 rad, wider than the fovea, so a letter is in view only for a step or
    // two. (A "look" saccade action was tried too: it made reading less reliable across seeds.)
    for (let k = 0; k < 25; k++) this.memory[k] = Math.max(GAINS.memory * this.memory[k], this.fovea[k]);
    x.set(this.retina.subarray(M * ROW, M * ROW + ROW), 0);   // eye level, where the 15-ray retina always was
    if (rows > 1) { x.set(this.retina.subarray(0, M * ROW), N_IN); x.set(this.retina.subarray(M * ROW + ROW), N_IN + M * ROW); }   // see retinaIndex
    x[RAYS * 3] = this.legs[0]; x[RAYS * 3 + 1] = this.legs[1];
    if (this.tone >= 0) x[RAYS * 3 + 2 + this.tone] = 1;                 // cochlea: one band per tone
    for (let k = 0; k < 3; k++) x[RAYS * 3 + 2 + k] += 0.05 * (R() - 0.5);
    x.set(this.fovea, RAYS * 3 + 5);
    for (const s of this.pad) x[RAYS * 3 + 30 + s] = 1;                  // what the pen has drawn
    x[BOARD_IN] = this.board ? 1 : 0;                                     // at the board or not
    x.set(this.memory, MEM0);
    const s = scene(x);
    for (let k = 0; k < SCENE; k++) if (s[k] > this.z[k]) this.z[k] = s[k];
    return x;
  }

  wallDist(dx, dy) {
    const tx = dx > 0 ? (ARENA - this.pos[0]) / dx : dx < 0 ? -this.pos[0] / dx : Infinity;
    const ty = dy > 0 ? (ARENA - this.pos[1]) / dy : dy < 0 ? -this.pos[1] / dy : Infinity;
    return Math.min(tx, ty);
  }

  // Turn, then walk d forward; objects are solid. Returns the distance moved, also added to dist.
  advance(turn, d) {
    this.heading += turn;
    const old = [...this.pos];
    this.pos[0] = clamp(this.pos[0] + d * Math.cos(this.heading), 0.3, ARENA - 0.3);
    this.pos[1] = clamp(this.pos[1] + d * Math.sin(this.heading), 0.3, ARENA - 0.3);
    for (const o of this.objects) {   // objects are solid
      const dd = Math.hypot(this.pos[0] - o.pos[0], this.pos[1] - o.pos[1]);
      if (dd < OBJ_R + 0.25) this.pos = old;
    }
    const moved = Math.hypot(this.pos[0] - old[0], this.pos[1] - old[1]);
    this.dist += moved;
    return moved;
  }

  // Jointed legs (#38, GAINS.joints): each hip has an angle in [-1, 1] (1 = forward) and an angular
  // velocity. Action a < 2 applies a backward torque to hip a (push), 2-3 a forward one to hip a - 2
  // (lift), -1 none. Damped dynamics, 10 substeps of 0.1: omega += dt (torque - damping omega). A
  // hip swinging back has its foot on the ground and propels the body; one swinging forward is in
  // the air. A full back stroke (sweep 2) of one leg moves and turns as one discrete push did (0.22,
  // 0.3 rad); both legs sweeping together walk straight. A push from rest sweeps about 1.4 in its
  // step and coasts about 0.6 into the next, so timing matters: lifting a leg at once wastes the
  // coast. The senses get each hip as (angle + 1) / 2, so a discrete leg state reads the same.
  limbs(a) {
    const u = [0, 0], sweep = [0, 0], dt = 0.1;
    if (a >= 0) u[a % 2] = a < 2 ? -GAINS.torque : GAINS.torque;
    for (let k = 0; k < 10; k++) for (let i = 0; i < 2; i++) {
      this.omega[i] += dt * (u[i] - GAINS.damping * this.omega[i]);
      const th = clamp(this.hip[i] + dt * this.omega[i], -1, 1);
      if (th === -1 || th === 1) this.omega[i] = 0;   // the joint's stop
      if (th < this.hip[i]) sweep[i] += this.hip[i] - th;
      this.hip[i] = th;
    }
    this.legs = this.hip.map(h => (h + 1) / 2);
    return sweep[0] + sweep[1] > 0 ? this.advance(0.15 * (sweep[0] - sweep[1]), 0.11 * (sweep[0] + sweep[1])) : 0;
  }

  // CPG legs (#38, GAINS.cpg): a spinal-like central pattern generator, not the actor, makes the
  // rhythm. One phase drives both hips in antiphase: hip i = amp i x cos(phase + i pi). Action a < 2
  // drives side a (amp 1), 2-3 stops side a - 2 (amp 0), -1 neither; then every amplitude decays by
  // cpgDecay, so a side keeps swinging only while it is driven. As in limbs, a hip swinging back is
  // on the ground and propels the body: both sides driven walk straight, one side turns. The senses
  // get each hip as (angle + 1) / 2. Returns the distance moved.
  cpgStep(a) {
    if (a >= 0 && a < 4) this.amp[a % 2] = a < 2 ? 1 : 0;
    const sweep = [0, 0], dt = GAINS.cpgRate / 10;
    for (let k = 0; k < 10; k++) {
      this.phase += dt;
      for (let i = 0; i < 2; i++) {
        const th = this.amp[i] * Math.cos(this.phase + i * Math.PI);
        if (th < this.hip[i]) sweep[i] += this.hip[i] - th;
        this.hip[i] = th;
      }
    }
    this.phase %= 2 * Math.PI;
    this.amp = this.amp.map(x => x * GAINS.cpgDecay);
    this.legs = this.hip.map(h => (h + 1) / 2);
    return sweep[0] + sweep[1] > 0 ? this.advance(0.15 * (sweep[0] - sweep[1]), 0.11 * (sweep[0] + sweep[1])) : 0;
  }

  step() {
    const b = this.brain, m = this.mode;
    // HISTORICAL SCAFFOLD, NOT A LEARNED HABIT: curriculum stage unlocks automatic gait
    // and removes lift actions. Keep it by default for compatibility, but measure its effect
    // against the opt-in unscaffolded arm before making general-learning claims.
    const habit = this.bodyScaffoldActive();
    if (habit && !GAINS.cpg) { this.legs = [1, 1]; this.hip = [1, 1]; this.omega = [0, 0]; }   // the CPG keeps its own rhythm   // jointed: the reflex brings both hips forward, at rest
    if (this.task >= 0) (this.perf.scene[m] ??= { n: 0, ok: 0, slots: Array(GAINS.slots).fill(0) }).slots[this.slot]++;
    const set = this.actionSetIndex();
    if (GAINS.hebb && (this.developing || GAINS.hebbOnline && b.learning)) b.hebbian(this.x);   // learned features (#65 item 4)
    const a = b.act(this.h, ACT_SETS[set]), mu = b.pi[a];
    this.lastAction = a;
    let r = m === "walk" ? 0 : -GAINS.stepCost, done = false, success = false;
    if (this.board) {   // write and copy (old or new letters): the pen
      this.pad.push(a - BODY.length);
      this.events.push({ type: "stroke", stroke: a - BODY.length });
      if (this.pad.length === 2) {
        const want = LETTERS[this.shown >= 0 ? this.shown : this.target][1];
        success = this.pad.every(s => want.includes(s)) && this.pad[0] !== this.pad[1];
        r = success ? 1 : 0; done = true;
      }
    } else if (GAINS.cpg && a < 4) {   // CPG legs (#38): drive or stop one side's oscillator
      if (m === "walk") r += 2 * this.cpgStep(a);
      else this.cpgStep(a);
    } else if (GAINS.joints && a < 4) {   // jointed legs (#38): a push or a lift is a torque on one hip
      if (m === "walk") r += 2 * this.limbs(a);
      else this.limbs(a);
    } else if (a < 2) {   // push a leg: moves only if that leg was forward
      if (this.legs[a]) {
        this.legs[a] = 0;
        const moved = this.advance(a === 0 ? 0.3 : -0.3, 0.22);
        if (m === "walk") r += 2 * moved;
      }
    } else if (a < 4) {
      this.legs[a - 2] = 1;
    } else {   // grasp: whatever is in reach and roughly ahead
      if (GAINS.cpg) this.cpgStep(-1);
      else if (GAINS.joints) this.limbs(-1);   // the legs still coast while the arm grasps
      let got = -1;
      this.objects.forEach((o, i) => {
        const dx = o.pos[0] - this.pos[0], dy = o.pos[1] - this.pos[1];
        const off = Math.abs(angleDiff(Math.atan2(dy, dx), this.heading));
        if (Math.hypot(dx, dy) < REACH + OBJ_R && off < 0.6) got = i;
      });
      this.events.push({ type: "grasp", object: got });
      if (got >= 0 && m !== "walk") {
        this.held = got; done = true; success = got === this.target;
        r = success ? 1 : -GAINS.wrongCost;
      }
    }
    if (this.bonus) { r += this.bonus; this.bonus = 0; }   // the viewer's reward (teach mode, #36)
    this.t++;
    const limit = m === "walk" ? 60 : GAINS.maxSteps, terminal = done;
    if (!done && this.t >= limit) {
      done = true;
      if (m === "walk") success = this.dist / this.t > 0.08;
    }
    this.ret += r;
    const stored = this.task < 0 ? this.hippo.head : -1;
    if (stored >= 0) this.hippo.store(this.x, this.slot, a, set, r, mu,
      terminal ? 1 : done ? 2 : 0, terminal && !success);  // perform mode stores nothing
    if (done && !terminal && m !== "walk" && GAINS.timeoutBootstrap) {
      const x = this.sense();
      b.learn(r, GAINS.timeoutBootstrap === 2 ? b.encode(x, this.context()) : null, true);
    } else if (done) {
      b.learn(r, null);
    } else {
      this.x = this.sense();
      this.h = b.encode(this.x, this.slot = this.context());
      b.learn(r, this.h);
    }
    if (stored >= 0) this.hippo.setPriority(stored, b.dopamine);
    if (done) this.finish(success);
    return { action: a, reward: r, done, success };
  }

  finish(success) {
    if (this.task >= 0) {   // perform mode: score it, leave the curriculum alone
      const s = this.perf.scene[this.mode];
      this.perf.n++; this.perf.ok += success ? 1 : 0; s.n++; s.ok += success ? 1 : 0;
      this.reset();
      return;
    }
    this.brain.commit(this.z, this.slot);
    this.episode++;
    const win = this.windows[this.playing];
    win.push(success ? 1 : 0);
    if (win.length > 50) win.shift();
    this.log.push({ stage: this.playing, success, steps: this.t, ret: this.ret });
    const rate = this.successRate();
    if (!this.graduated && this.playing === this.stage && win.length === 50 && rate >= STAGES[this.stage].pass) {
      this.passedRate = rate; this.passedAt[this.stage] = this.episode;
      this.brain.consolidate();
      if (this.stage < STAGES.length - 1) {
        this.events.push({ type: "stage", from: this.stage, episodes: this.episode, rate });
        this.stage++; this.windows[this.stage] = [];
      } else {
        this.graduated = true;
        this.events.push({ type: "graduated", episodes: this.episode });
      }
    }
    // Interleaved replay: learning a new skill with one network overwrites the old ones
    // (catastrophic forgetting; without this, grasp/listen/read fell to chance once it learned to
    // write). So some episodes rehearse an earlier skill, as hippocampal replay interleaves old
    // experience with new (complementary learning systems). Walking is not replayed: it is an
    // automatic habit by then, and replaying its distance reward fought against stopping to grasp.
    // After graduation it cycles grasp, listen, read and write.
    if (this.graduated) this.playing = this.playing % (STAGES.length - 1) + 1;
    else this.playing = this.stage > 1 && this.rand() < GAINS.replay ? 1 + Math.floor(this.rand() * (this.stage - 1)) : this.stage;
    // Sleep: offline replay from the episodic store, between episodes.
    if (GAINS.sleepEvery && this.episode % GAINS.sleepEvery === 0) this.brain.sleep(this.hippo, GAINS.sleepSize, this.rand);
    this.reset();
  }

  setStage(s) { this.stage = this.playing = s; this.windows[s] = []; this.reset(); }

  // A critical period for the learned features (#65 item 4): before any reward learning, `steps` steps of
  // free play with learning off, in which only the Hebbian features learn; with hebbOnline off they stay
  // fixed after it. It runs on its own random stream and then replays the first episode, so the curriculum
  // that follows draws exactly what it would have without it: only the features differ.
  develop(steps) {
    if (!GAINS.hebb) return;   // nothing to learn: leave the world exactly as it is
    const R = this.rand, start = this.episodeRand, b = this.brain;
    R.state = (start ^ 0x9E3779B9) >>> 0;
    this.perform("any", false); this.developing = true;
    for (let i = 0; i < steps; i++) this.step();
    this.developing = false; this.perform(null);
    R.state = start; this.reset();
    this.events = []; this.perf = { n: 0, ok: 0, scene: {} }; b.nActive = b.nEncode = 0;
  }

  // Perform mode: use the brain with learning off, every episode on one skill, or on a random scene
  // with "any" (free play). No weight, window, log or stage changes, so a saved brain can be used or
  // checked without training it further. perf.scene[key] = {n, ok, slots: steps per context slot}.
  // perform(null) goes back to training on `stage`.
  perform(key, greedy = GAINS.performGreedy.includes(key), lesson = null) {
    const b = this.brain;
    b.ev.fill(0); b.eP.fill(0);   // a half-done training episode's traces must not carry over
    this.lesson = lesson;
    if (key === null) {
      this.task = -1; b.learning = true; b.greedy = false; this.playing = this.stage;
    } else {
      const s = key === "any" ? STAGES.length : STAGES.findIndex(st => st.key === key);
      if (s < 0) throw new Error(`unknown skill "${key}"; valid: ${STAGES.map(st => st.key).join(", ")}, any`);
      this.task = s; if (s < STAGES.length) this.playing = s;
      b.learning = false; b.greedy = greedy; this.perf = { n: 0, ok: 0, scene: {} };
    }
    this.reset();
  }

  // Teach mode (#36): the viewer is the teacher. lesson = {objects: [{pos: [x, y], letter: 0-2} or
  // {pos, color: 0-2}, up to 6], tone: 0-2 or -1 (silent)}. Every episode replays that room with the
  // creature dropped somewhere clear, and the tone names the object to fetch, graded by the listen
  // and read rules. It runs as perform mode (curriculum, windows and store untouched, sampling), but
  // learn = true leaves learning on, so the viewer's reward() and the task's own reward shape it.
  teach(lesson, learn = true) {
    const idx = v => Number.isInteger(v) && v >= 0 && v < 3, inside = v => Number.isFinite(v) && v >= OBJ_R && v <= ARENA - OBJ_R;
    const objects = (lesson.objects || []).map(o => {
      const letter = o.letter ?? -1, color = o.color ?? -1;
      if (!Array.isArray(o.pos) || !o.pos.every(inside) || idx(letter) === idx(color)) throw new Error("teach: each object needs pos in the room and one letter or color 0-2");
      return { pos: [o.pos[0], o.pos[1]], letter: idx(letter) ? letter : -1, color: idx(color) ? color : -1 };
    });
    const tone = lesson.tone ?? -1;
    if (objects.length > 6 || !(tone === -1 || idx(tone))) throw new Error("teach: at most 6 objects, tone -1 or 0-2");
    this.perform(objects.some(o => o.letter >= 0) ? "read" : "listen", false, { objects, tone });
    this.brain.learning = learn;
  }

  // A reward from outside the world, added to the next step's reward, so it reaches the brain only
  // through the TD error (dopamine), like any other reward. Works in every mode.
  reward(r = 1) { this.bonus = (this.bonus || 0) + r; }

  // Save and load: weights (including the fixed random wiring) plus curriculum progress. A loaded
  // world replays the current episode from its start, so it acts exactly as the saved one would
  // have from that point. JSON.stringify(world) calls toJSON.
  toJSON() {
    const b = this.brain, arr = a => Array.from(a);
    // A save made while performing resumes training on its own stage.
    return { version: 5, retina: b.rows > 1 ? "grid" : "rays", scaffold: this.scaffold,
      rand: this.episodeRand, stage: this.stage, playing: this.task >= 0 ? this.stage : this.playing, episode: this.episode,
      graduated: this.graduated, passedRate: this.passedRate, windows: this.windows,
      passedAt: Array.from(this.passedAt, x => x ?? null),
      brain: { idx: arr(b.idx), wIn: arr(b.wIn), bias: arr(b.bias), gate: arr(b.gate), v: arr(b.v), P: arr(b.P), hh: b.hh,
        proto: arr(b.proto), uses: arr(b.uses), fast: arr(b.fast), slow: arr(b.slow), active: b.active,
        syn: mapSyn(b.syn, toB64) },   // without it a loaded SI brain forgets faster than the one saved
      hippo: this.hippo.toJSON(this.memAt), meta: this.meta };
  }

  // Perform-mode success per learned skill, measured on a copy so this world is left as it was.
  scores(episodes = 100) {
    const c = World.fromJSON(JSON.parse(JSON.stringify(this)));
    return Object.fromEntries(STAGES.slice(0, this.graduated ? STAGES.length : this.stage).map(({ key }) => {
      c.perform(key);
      while (c.perf.n < episodes) c.step();
      return [key, +(c.perf.ok / c.perf.n).toFixed(2)];
    }));
  }

  // A save for a file: records {saved, episode, scores} in meta.saves first, then serialises.
  save(extra = {}) {
    this.meta.saves.push({ saved: new Date().toISOString(), episode: this.episode, scores: this.scores() });
    return JSON.stringify({ ...this.toJSON(), ...extra });
  }

  // Old saves keep loading as the brain grows (#63), in a fixed order: v3 to v4, v4 to v5, more
  // slots, more stages. A step that cannot read its input leaves it unchanged, so fromJSON's checks reject it.
  // Never across an N_IN change: new senses make a new brain, not a migrated one.
  static migrate(o) {
    if (!o || !o.brain || !Array.isArray(o.brain.gate) || !Array.isArray(o.windows)) return o;
    o = { ...o, brain: { ...o.brain } };
    o.retina ??= "rays";   // saves from before #94 had only the 15-ray retina
    const b = o.brain, H = GAINS.hidden, spare = rng(0x5107);
    // upgradeV3: the told gate had one row per stage, in STAGES order. Each becomes a slot whose
    // prototype is the scene code that stage produces (measured), with enough uses to keep it.
    if (o.version === 3 && b.gate.length === V3_CODES.length * H) {
      Object.assign(b, { proto: V3_CODES.flat(), uses: V3_CODES.map(() => 50) });
      o.version = 4;
    }
    // upgradeV4: no synaptic intelligence record (#56). SI cannot protect what was learned before it
    // tracked anything (omega is a path integral), so Omega starts at 0 and the anchor at the weights.
    if (o.version === 4 && Array.isArray(b.P) && Array.isArray(b.v)) {
      b.syn = mapSyn({ P: syn(b.P), v: syn(b.v) }, toB64);
      o.version = 5;
    }
    // growSlots: fewer slots than GAINS.slots gets fresh free rows appended; slot ids stay valid.
    const n = Array.isArray(b.uses) ? b.uses.length : 0;
    if (o.version === 5 && n < GAINS.slots && b.gate.length === n * H && Array.isArray(b.proto) && b.proto.length === n * SCENE) {
      const add = GAINS.slots - n;
      b.gate = b.gate.concat(Array.from({ length: add * H }, () => spare() >= GAINS.gate ? 1 : 0));
      b.proto = b.proto.concat(Array(add * SCENE).fill(0));
      b.uses = b.uses.concat(Array(add).fill(0));
      for (const k of ["fast", "slow"]) if (Array.isArray(b[k]) && b[k].length === n) b[k] = b[k].concat(Array(add).fill(0));
    }
    // growStages: one empty window per new stage; a graduated brain resumes at the first new one.
    const s = o.windows.length;
    if (s < STAGES.length) {
      o.windows = o.windows.concat(Array.from({ length: STAGES.length - s }, () => []));
      if (o.graduated) Object.assign(o, { graduated: false, stage: s, playing: s });
    }
    return o;
  }

  static fromJSON(o) {   // o comes from a user's file: check its shape before trusting it
    o = World.migrate(o);   // first: ob below must point at the migrated brain
    const retinaOk = o && ["rays", "grid"].includes(o.retina);   // the retina sets the brain's shape, so build that one
    const w = new World(1, retinaOk ? o.retina : "rays", o?.scaffold ?? "curriculum"),
      b = w.brain, ob = o && o.brain;
    const KEYS = ["idx", "wIn", "bias", "gate", "v", "P", "proto", "uses"];
    let sy = null;   // the SI record: three Float32Arrays per weight array, each its shape, Omega and omega >= 0
    try { sy = mapSyn(ob.syn, s => fromB64(s, Float32Array)); } catch {}
    const synOk = sy && ["P", "v"].every(k => SYN.every(f => sy[k][f].length === b[k].length && sy[k][f].every(Number.isFinite))
      && sy[k].omega.every(x => x >= 0) && sy[k].Omega.every(x => x >= 0));
    const ok = o && o.version === 5 && ob && synOk && retinaOk && Array.isArray(o.windows) && o.windows.length === STAGES.length && o.windows.every(Array.isArray)
      && Number.isInteger(o.stage) && o.stage >= 0 && o.stage < STAGES.length
      && Number.isInteger(o.playing) && o.playing >= 0 && o.playing < STAGES.length
      && KEYS.every(k => Array.isArray(ob[k]) && ob[k].length === b[k].length && ob[k].every(Number.isFinite))
      && ob.idx.every(i => Number.isInteger(i) && i >= 0 && i < b.nIn) && ob.gate.every(g => g === 0 || g === 1)
      && ob.proto.every(p => p >= 0 && p <= 1) && ob.uses.every(u => Number.isInteger(u) && u >= 0)
      && (ob.hh === undefined || Number.isFinite(ob.hh));
    // An older save without an episodic store loads with an empty one.
    const hippo = o && o.hippo === undefined ? new Hippocampus(GAINS.memCap, b.nIn) : Hippocampus.fromJSON(o && o.hippo, b.nIn);
    if (!ok || !hippo) throw new Error("not a Brain World save, or saved by an older version or with a different brain size");
    w.hippo = hippo;
    for (const k of KEYS) b[k].set(ob[k]);
    b.hh = ob.hh; b.syn = sy;
    // Surprise per slot (#65): optional, so a save from before it loads with none tracked yet.
    const track = k => Array.isArray(ob[k]) && ob[k].length === b[k].length && ob[k].every(x => Number.isFinite(x) && x >= 0);
    if (track("fast") && track("slow")) { b.fast.set(ob.fast); b.slow.set(ob.slow); }
    b.active = Number.isInteger(ob.active) && ob.active >= -1 && ob.active < GAINS.slots ? ob.active : -1;
    Object.assign(w, { stage: o.stage, playing: o.playing, episode: o.episode | 0, graduated: !!o.graduated,
      passedRate: o.passedRate, windows: o.windows.map(win => win.slice(-50).map(x => x ? 1 : 0)), events: [] });
    // Pass episodes (#98): optional, so a save from before them loads with none known. Read leniently,
    // like meta: a bad entry is dropped, never a reason to reject the brain.
    w.passedAt = Array.isArray(o.passedAt) ? o.passedAt.slice(0, STAGES.length).map(x => Number.isInteger(x) && x >= 0 ? x : undefined) : [];
    // meta is a plain record, never read back into the brain; a save from before it has unknown birth facts.
    const m = o.meta && typeof o.meta === "object" && !Array.isArray(o.meta) ? o.meta : { seed: null, created: null, gains: null };
    w.meta = { ...m, saves: Array.isArray(m.saves) ? [...m.saves] : [] };   // a copy: saving must not change o
    w.rand.state = o.rand >>> 0;
    w.reset();
    return w;
  }

  successRate(s = this.stage) {
    const w = this.windows[s];
    return w.length ? w.reduce((p, q) => p + q, 0) / w.length : 0;
  }
}

// How many episodes each learned stage took, for the page's curriculum panel (#98). A count comes
// from the page's own stageDone, else the world's pass episodes (passedAt). A save from before both
// (fixtures/v3-seed1.json) has none, and its count stays undefined. Two other sources look usable
// but are not: meta rows say when a save was made, not when a skill passed, and the page always
// saved stageStarts with stageDone, so where stageDone lacks a count the next stage's start is the
// episode the brain was loaded at. starts[i] is where stage i's episode counter begins.
export function stageHistory(w, page = {}) {
  const nums = v => Array.isArray(v) ? Array.from(v, x => Number.isFinite(x) && x >= 0 ? x : undefined) : [];
  const done = nums(page && page.stageDone), starts = nums(page && page.stageStarts), at = w.passedAt || [];
  const diff = (a, b) => a !== undefined && b !== undefined && a >= b ? a - b : undefined;
  const begin = i => i === 0 ? 0 : at[i - 1];
  for (let i = 0; i < STAGES.length; i++) {
    if (i < w.stage || w.graduated) done[i] ??= diff(at[i], begin(i));
    else done[i] = undefined;
    if (i <= w.stage) starts[i] ??= begin(i) ?? (i === w.stage ? w.episode : undefined);
  }
  const fit = v => Array.from({ length: STAGES.length }, (_, i) => v[i]);
  return { done: fit(done), starts: fit(starts) };
}

// The panel line for a learned stage: no number when none could be recovered, never "undefined".
export const learnedText = n => Number.isFinite(n) ? `Learned in ${n} episodes` : "Learned";

function rayCircle(p, dx, dy, c, r) {
  const fx = p[0] - c[0], fy = p[1] - c[1];
  const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - r * r, disc = bq * bq - cq;
  if (disc < 0) return null;
  const t = -bq - Math.sqrt(disc);
  return t > 0 ? t : null;
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
