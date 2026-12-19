import { describe, expect, it, vi } from 'vitest';
import { readBoundedJson } from './read-json';

function post(body: BodyInit | null): Request {
  return new Request('http://localhost/api/plan', {
    method: 'POST',
    body,
    // Node's fetch requires this flag for streamed request bodies.
    ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
  } as RequestInit);
}

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

describe('readBoundedJson', () => {
  it('parses a body within the bound', async () => {
    const result = await readBoundedJson(post('{"a":1}'), 64);
    expect(result).toEqual({ kind: 'ok', value: { a: 1 } });
  });

  it('reassembles a body delivered in several chunks', async () => {
    const result = await readBoundedJson(post(streamOf(['{"a":', '[1,2', ',3]}'])), 64);
    expect(result).toEqual({ kind: 'ok', value: { a: [1, 2, 3] } });
  });

  it('rejects on a declared Content-Length above the bound without reading', async () => {
    // Request constructors drop Content-Length (forbidden header), so the
    // declared size is exercised with a request-shaped stub.
    const getReader = vi.fn();
    const declared = {
      headers: new Headers({ 'content-length': '9000' }),
      body: { getReader },
    } as unknown as Request;
    expect(await readBoundedJson(declared, 8192)).toEqual({ kind: 'too_large' });
    expect(getReader).not.toHaveBeenCalled();
  });

  it('rejects a streamed body that exceeds the bound with no Content-Length', async () => {
    const result = await readBoundedJson(post(streamOf(['"', 'x'.repeat(40), 'x'.repeat(40), '"'])), 64);
    expect(result).toEqual({ kind: 'too_large' });
  });

  it('accepts a body of exactly maxBytes', async () => {
    const body = JSON.stringify('x'.repeat(62));
    expect(body.length).toBe(64);
    const result = await readBoundedJson(post(body), 64);
    expect(result.kind).toBe('ok');
  });

  it('reports invalid JSON', async () => {
    expect(await readBoundedJson(post('{not json'), 64)).toEqual({ kind: 'invalid_json' });
  });

  it('reports a missing body as invalid JSON', async () => {
    expect(await readBoundedJson(post(null), 64)).toEqual({ kind: 'invalid_json' });
  });
});
