import { describe, expect, it } from 'vitest';
import { TtlCache } from './ttl-cache';

describe('TtlCache', () => {
  it('returns cached value within TTL', () => {
    let now = 1000;
    const clock = () => now;
    const cache = new TtlCache<string, number>(60_000, clock);

    cache.set('k', 42);
    now = 50_000;
    expect(cache.get('k')).toBe(42);
  });

  it('evicts after TTL expires', () => {
    let now = 1000;
    const clock = () => now;
    const cache = new TtlCache<string, number>(60_000, clock);

    cache.set('k', 42);
    now = 1000 + 60_001;
    expect(cache.get('k')).toBeUndefined();
  });

  it('returns undefined for missing key', () => {
    const cache = new TtlCache<string, number>(60_000, () => 0);
    expect(cache.get('missing')).toBeUndefined();
  });

  it('getOrCompute calls factory once within TTL', async () => {
    let now = 0;
    const clock = () => now;
    const cache = new TtlCache<string, string>(60_000, clock);
    let calls = 0;
    const factory = async () => {
      calls++;
      return 'value';
    };

    expect(await cache.getOrCompute('k', factory)).toBe('value');
    now = 30_000;
    expect(await cache.getOrCompute('k', factory)).toBe('value');
    expect(calls).toBe(1);
  });

  it('getOrCompute calls factory again after TTL', async () => {
    let now = 0;
    const clock = () => now;
    const cache = new TtlCache<string, string>(60_000, clock);
    let calls = 0;
    const factory = async () => {
      calls++;
      return `v${calls}`;
    };

    expect(await cache.getOrCompute('k', factory)).toBe('v1');
    now = 61_000;
    expect(await cache.getOrCompute('k', factory)).toBe('v2');
    expect(calls).toBe(2);
  });
});

describe('TtlCache bound', () => {
  it('never holds more than maxEntries, evicting the oldest first', () => {
    const cache = new TtlCache<string, number>(60_000, () => 0, 3);
    for (const [i, key] of ['a', 'b', 'c', 'd', 'e'].entries()) cache.set(key, i);
    expect(cache.size).toBe(3);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(2);
    expect(cache.get('e')).toBe(4);
  });

  it('releases expired entries before evicting live ones', () => {
    let now = 0;
    const cache = new TtlCache<string, number>(1_000, () => now, 3);
    cache.set('old-1', 1);
    cache.set('old-2', 2);
    now = 500;
    cache.set('live', 3);
    now = 1_200;
    cache.set('new', 4);
    expect(cache.size).toBe(2);
    expect(cache.get('live')).toBe(3);
    expect(cache.get('new')).toBe(4);
  });

  it('re-setting an existing key does not evict other entries', () => {
    const cache = new TtlCache<string, number>(60_000, () => 0, 2);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('a', 3);
    expect(cache.size).toBe(2);
    expect(cache.get('a')).toBe(3);
    expect(cache.get('b')).toBe(2);
  });

  it('defaults to 64 entries', () => {
    const cache = new TtlCache<number, number>(60_000, () => 0);
    for (let i = 0; i < 200; i += 1) cache.set(i, i);
    expect(cache.size).toBe(64);
  });
});
