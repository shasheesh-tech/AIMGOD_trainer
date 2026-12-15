/**
 * Deterministic 32-bit PRNG (Mulberry32) for reproducible Scenario Engine runs.
 * Benchmarks and automated regression tests pass explicit integer seeds;
 * normal free-play runs generate a random seed once at session init.
 */
export class SeededRng {
  private state: number;
  public readonly initialSeed: number;

  constructor(seed?: number) {
    const resolved =
      typeof seed === 'number' && Number.isFinite(seed)
        ? Math.floor(seed) >>> 0
        : (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() >>> 0)) >>> 0;
    this.initialSeed = resolved === 0 ? 1 : resolved;
    this.state = this.initialSeed;
  }

  /** Uniform float in [0, 1). */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Uniform float in [min, max). */
  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Uniform integer in [min, maxInclusive]. */
  public int(min: number, maxInclusive: number): number {
    if (maxInclusive <= min) return min;
    return min + Math.floor(this.next() * (maxInclusive - min + 1));
  }

  /** Pick an element uniformly from a non-empty array. */
  public pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  /** Bernoulli coin flip with probability p in [0, 1]. */
  public chance(p: number): boolean {
    return this.next() < p;
  }
}
