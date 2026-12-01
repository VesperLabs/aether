/**
 * A gold drop drawn as a little heap of coin stacks: the layout of the stacks, the order the
 * coins land in, and the pixels of the pile. Pure, and seeded by the drop's id, so every client
 * draws the same pile. Drawing to a texture is `coin-pile-texture.ts`.
 */

/** The coin's colours, by the letters the sprites below are drawn in. */
export const COIN_PALETTE: Record<string, number> = {
  a: 0x140c1c,
  b: 0xdeeed6,
  c: 0xdad45e,
  d: 0xd27d2c,
  e: 0x854c30,
};

/* A stack of N coins is a top face, a rim band for each coin under it, and a bottom. */
const CAP_SINGLE = ["..aaaa..", ".abbbca.", "abccccca", "adccccda"];
const CAP_STACK = ["..aaaa..", ".abbcca.", "abccccca", "adccccda"];
const BAND = ["aedcddea", "adeeeeda"];
const BOTTOM = [".adcdda.", "..aaaa.."];
/** One coin lying flat, as it flies. */
export const SINGLE_COIN = [...CAP_SINGLE, ...BOTTOM];

/** The pile is drawn on a square this many pixels wide... */
export const PILE_SIZE = 112;
/** ...with the ground under its middle this many pixels down. */
export const PILE_GROUND_Y = 72;
const COIN_HALF_WIDTH = 4;
/** Piles past this much gold grow faster than the small ones. */
const BIG_PILE_GOLD = 100;
/** Big piles spread out so their stacks average about this many coins, rather than tower. */
const AVERAGE_STACK = 6;
/** The most coins drawn, however much gold is in the pile. */
const MAX_COINS = 220;

/** A stack of `n` coins whose base sits at (x, y) from the pile's middle on the ground. */
export interface CoinStack {
  x: number;
  y: number;
  n: number;
  /** A coin that spilled off, lying apart from the heap. */
  loose?: boolean;
  /** Its place in the landing order: middle first, loose coins last. */
  rank: number;
}

/** One coin of the pile: the stack it lands on and how high (1 = on the ground). */
export interface CoinLanding {
  stack: number;
  layer: number;
}

/** The rows of a stack of `n` coins. */
export function stackRows(n: number): string[] {
  const rows = [...(n === 1 ? CAP_SINGLE : CAP_STACK)];
  for (let i = 1; i < n; i++) rows.push(...BAND);
  return rows.concat(BOTTOM);
}

/** How many coins show for an amount of gold: a few for a little, a heap for a lot. */
export function coinsForGold(gold: number): number {
  const amount = Math.max(0, gold);
  const small = 3 * Math.log2(amount + 1);
  /* Past a hundred gold it climbs much faster, so a real haul looks like one */
  const big = amount > BIG_PILE_GOLD ? 30 * Math.log2(amount / BIG_PILE_GOLD) : 0;
  return Math.max(1, Math.min(MAX_COINS, Math.round(small + big)));
}

/** A number from a string, to seed the pile with a drop's id. */
export function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** mulberry32: a small seeded random in [0, 1). */
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pixels a stack covers, inclusive, with its base at (x, y). */
function stackBox(s: { x: number; y: number; n: number }) {
  return { x0: s.x - 4, x1: s.x + 3, y0: s.y - 5 - 2 * (s.n - 1), y1: s.y };
}

/**
 * Lays out `coins` as a mound of stacks, back to front.
 *
 * Stacks stand on a staggered grid (6px apart, odd rows shifted 3px, rows 3px deep), so
 * every overlap shows the same amount of the coin behind and none peeks out as a sliver.
 * The spots nearest the middle are used, about 1.3 × √coins of them (more for big piles), and coins are dealt by
 * a dome (1 − (d/R)²) so the middle stands tallest. A few coins spill off as loose coins on
 * clear ground just past the rim.
 */
export function layoutPile(coins: number, seed: number): CoinStack[] {
  const r = seeded(seed);
  const loose = coins < 3 ? 0 : Math.min(Math.floor(coins * 0.08 + r() * 2), 6);
  let left = coins - loose;
  /* Small piles grow taller and wider together; big ones mostly spread, about 6 coins a stack */
  const spread = Math.max(Math.sqrt(left) * 1.3, left / AVERAGE_STACK);
  const slotCount = Math.max(1, Math.min(left, Math.round(spread)));

  const slots: { x: number; y: number; d: number }[] = [];
  for (let gy = -8; gy <= 8; gy++)
    for (let gx = -8; gx <= 8; gx++) {
      const x = gx * 6 + (gy & 1 ? 3 : 0);
      const y = gy * 3;
      slots.push({ x, y, d: Math.hypot(x, y / 0.6) + r() * 2 });
    }
  slots.sort((p, q) => p.d - q.d);
  const used = slots.slice(0, slotCount);
  const R = used[used.length - 1].d + 3;

  const weights = used.map((s) => Math.max(0.15, 1 - (s.d / R) ** 2));
  const total = weights.reduce((a, b) => a + b, 0);
  const stacks: CoinStack[] = used.map((s, i) => ({
    x: s.x,
    y: s.y,
    n: Math.max(1, Math.floor((weights[i] / total) * left)),
    rank: i,
  }));
  left -= stacks.reduce((a, s) => a + s.n, 0);
  /* Rounding down leaves a few over: each goes to the stack that rounding shorted most, so
     they spread over the mound instead of piling up into a spike in the middle */
  const shorted = stacks
    .map((s, i) => ({ i, by: (weights[i] / total) * (coins - loose) - s.n }))
    .sort((a, b) => b.by - a.by);
  for (let k = 0; left > 0; k = (k + 1) % stacks.length, left--) stacks[shorted[k].i].n++;
  /* The one-coin minimum can overshoot instead: take it back from the tallest */
  while (left < 0) {
    const tallest = stacks.reduce((a, b) => (b.n > a.n ? b : a));
    if (tallest.n <= 1) break;
    tallest.n--;
    left++;
  }

  const clear = (a: ReturnType<typeof stackBox>) =>
    stacks.every((s) => {
      const b = stackBox(s);
      return a.x1 + 1 < b.x0 || b.x1 + 1 < a.x0 || a.y1 + 1 < b.y0 || b.y1 + 1 < a.y0;
    });
  for (let i = 0; i < loose; i++)
    for (let tries = 0; tries < 30; tries++) {
      const angle = r() * Math.PI * 2;
      const dist = R + 2 + r() * 5 + tries * 0.3;
      const coin = {
        x: Math.round(Math.cos(angle) * dist),
        y: Math.round(Math.sin(angle) * dist * 0.6),
        n: 1,
        loose: true,
        rank: stacks.length,
      };
      if (clear(stackBox(coin))) {
        stacks.push(coin);
        break;
      }
    }
  /* Painter's order: back first, then left to right */
  return stacks.sort((p, q) => p.y - q.y || p.x - q.x);
}

/**
 * The order the coins land in: a layer at a time across the heap, middle first, so the
 * stacks rise together; the loose coins spill last.
 */
export function landingOrder(stacks: readonly CoinStack[]): CoinLanding[] {
  const byRank = stacks.map((s, i) => ({ s, i })).sort((p, q) => p.s.rank - q.s.rank);
  const heap = byRank.filter(({ s }) => !s.loose);
  const top = Math.max(0, ...heap.map(({ s }) => s.n));
  const order: CoinLanding[] = [];
  for (let layer = 1; layer <= top; layer++)
    for (const { s, i } of heap) if (s.n >= layer) order.push({ stack: i, layer });
  for (const { s, i } of byRank) if (s.loose) order.push({ stack: i, layer: 1 });
  return order;
}

/** Where a coin lands, from the pile's top-left: the top-left of its single-coin sprite. */
export function landingSpot(stack: CoinStack, layer: number) {
  return {
    x: PILE_SIZE / 2 + stack.x - COIN_HALF_WIDTH,
    y: PILE_GROUND_Y + stack.y - SINGLE_COIN.length + 1 - 2 * (layer - 1),
  };
}

/** The pile's pixels as palette letters ("." is clear), and the stack each pixel belongs to. */
export interface PilePixels {
  pixels: string[];
  owners: number[];
}

/**
 * The pile's pixels, with `heights` coins on each stack (all of them when unset). Where a
 * stack's outline lies against the outline of one in front of it, inside the pile, it takes its
 * own coin's colour, so no border ever doubles up.
 */
export function renderPile(stacks: readonly CoinStack[], heights?: readonly number[]): PilePixels {
  const G = PILE_SIZE;
  const chr: string[] = Array(G * G).fill(".");
  const own: number[] = Array(G * G).fill(-1);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= G || y >= G ? -1 : y * G + x);
  stacks.forEach((s, k) => {
    const n = heights ? heights[k] : s.n;
    if (!n) return;
    const rows = stackRows(n);
    const top = PILE_GROUND_Y + s.y - rows.length + 1;
    rows.forEach((line, ry) => {
      for (let rx = 0; rx < line.length; rx++) {
        const i = at(G / 2 + s.x - COIN_HALF_WIDTH + rx, top + ry);
        if (line[rx] !== "." && i >= 0) {
          chr[i] = line[rx];
          own[i] = k;
        }
      }
    });
  });

  const out = chr.slice();
  const N4 = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const isEdge = (x: number, y: number) =>
    N4.some(([dx, dy]) => at(x + dx, y + dy) < 0 || chr[at(x + dx, y + dy)] === ".");
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const i = at(x, y);
      if (chr[i] !== "a" || isEdge(x, y)) continue;
      const front = N4.find(([dx, dy]) => {
        const n = at(x + dx, y + dy);
        return chr[n] === "a" && own[n] > own[i];
      });
      if (!front) continue;
      /* Take a colour from this coin, looking away from the front stack first */
      const [fx, fy] = front;
      const tries = [
        [-fx, -fy],
        [fy, fx],
        [-fy, -fx],
        [-fx + fy, -fy + fx],
        [-fx - fy, -fy - fx],
        [-2 * fx, -2 * fy],
      ];
      const src = tries
        .map(([dx, dy]) => at(x + dx, y + dy))
        .find((j) => j >= 0 && own[j] === own[i] && chr[j] !== "a");
      out[i] = src !== undefined ? chr[src] : "d";
    }
  return { pixels: out, owners: own };
}

/** One row of the pile: the stacks standing on the same line, drawn and sorted together. */
export interface PileRow {
  /** The row's base, from the pile's middle on the ground: it sorts against feet by this. */
  baseY: number;
  pixels: string[];
}

/**
 * The pile split into its rows, back to front, so each sorts on its own base and a player
 * can stand between them. Seams were already cleaned on the whole pile.
 */
export function pileRows(stacks: readonly CoinStack[], { pixels, owners }: PilePixels): PileRow[] {
  const bases = [...new Set(stacks.map((s) => s.y))].sort((a, b) => a - b);
  return bases.map((baseY) => ({
    baseY,
    pixels: pixels.map((ch, i) => (owners[i] >= 0 && stacks[owners[i]].y === baseY ? ch : ".")),
  }));
}
