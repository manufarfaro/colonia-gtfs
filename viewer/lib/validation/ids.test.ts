import { describe, expect, it } from 'vitest';
import { isValidLineId, isValidStopId } from './ids';

describe('isValidLineId', () => {
  it.each(['4', '8', 'L10', '4-A', 'x_1', 'a'.repeat(16)])('accepts %s', (id) => {
    expect(isValidLineId(id)).toBe(true);
  });

  it.each(['', 'a'.repeat(17), '4 ', '4/..', '1:4', 'línea', '4\n', '{4}'])('rejects %j', (id) => {
    expect(isValidLineId(id)).toBe(false);
  });
});

describe('isValidStopId', () => {
  it.each(['121', '1:121', 'sol-antigua:3', 'stop_1.a', 'a'.repeat(64)])('accepts %s', (id) => {
    expect(isValidStopId(id)).toBe(true);
  });

  it.each(['', 'a'.repeat(65), '1:121 ', '../etc', 'a"b', '1:121\n', 'parada ñ'])('rejects %j', (id) => {
    expect(isValidStopId(id)).toBe(false);
  });
});
