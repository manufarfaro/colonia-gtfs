export type Clock = () => number;

interface CacheEntry<V> {
  value: V;
  expiresAt: number;
}

const DEFAULT_MAX_ENTRIES = 64;

// Keys can come from request input, so the cache is bounded: on insert it
// releases expired entries and, if still full, evicts the oldest one.
export class TtlCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>();

  constructor(
    private readonly ttlMs: number,
    private readonly clock: Clock = () => Date.now(),
    private readonly maxEntries: number = DEFAULT_MAX_ENTRIES,
  ) {}

  get size(): number {
    return this.store.size;
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (this.clock() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value;
  }

  set(key: K, value: V): void {
    this.store.delete(key);
    if (this.store.size >= this.maxEntries) this.purgeExpired();
    while (this.store.size >= this.maxEntries) {
      this.store.delete(this.store.keys().next().value as K);
    }
    this.store.set(key, { value, expiresAt: this.clock() + this.ttlMs });
  }

  async getOrCompute(key: K, factory: () => Promise<V>): Promise<V> {
    const hit = this.get(key);
    if (hit !== undefined) return hit;
    const value = await factory();
    this.set(key, value);
    return value;
  }

  private purgeExpired(): void {
    const now = this.clock();
    for (const [key, entry] of this.store) {
      if (now > entry.expiresAt) this.store.delete(key);
    }
  }
}
