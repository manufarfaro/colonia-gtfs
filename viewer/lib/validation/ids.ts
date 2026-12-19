// Shapes accepted for path identifiers before they are forwarded upstream.
// They cover GTFS ids as OTP emits them (optionally feed-scoped, "1:121")
// while keeping the key space of anything derived from them bounded.
const LINE_ID = /^[A-Za-z0-9_-]{1,16}$/;
const STOP_ID = /^[A-Za-z0-9_.:-]{1,64}$/;

export function isValidLineId(value: string): boolean {
  return LINE_ID.test(value);
}

export function isValidStopId(value: string): boolean {
  return STOP_ID.test(value);
}
