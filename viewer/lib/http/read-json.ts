export type BoundedJson =
  | { kind: 'ok'; value: unknown }
  | { kind: 'too_large' }
  | { kind: 'invalid_json' };

// Reads a request body as JSON without buffering more than `maxBytes`.
// The declared Content-Length is only a fast path: the stream is cut as
// soon as the bound is exceeded, so chunked or mislabelled bodies cannot
// get past it.
export async function readBoundedJson(req: Request, maxBytes: number): Promise<BoundedJson> {
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) return { kind: 'too_large' };
  if (!req.body) return { kind: 'invalid_json' };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return { kind: 'too_large' };
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { kind: 'ok', value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { kind: 'invalid_json' };
  }
}
