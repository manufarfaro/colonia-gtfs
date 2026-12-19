import { NextResponse } from 'next/server';
import { readBoundedJson } from '@/lib/http/read-json';
import { OtpUnavailableError, queryOtp } from '@/lib/otp/client';
import { PLAN_QUERY } from '@/lib/otp/queries';
import { translatePlanResponse } from '@/lib/otp/translate-plan';
import { planRequestSchema } from '@/lib/validation/plan';

// A valid plan request is ~120 bytes.
const MAX_BODY_BYTES = 8192;

export async function POST(req: Request): Promise<Response> {
  const body = await readBoundedJson(req, MAX_BODY_BYTES);
  if (body.kind === 'too_large') {
    return NextResponse.json({ error: 'payload_too_large' }, { status: 413 });
  }
  if (body.kind === 'invalid_json') {
    return NextResponse.json({ error: 'invalid_request', details: ['body must be JSON'] }, { status: 400 });
  }

  const parsed = planRequestSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_request', details: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const { data, latencyMs } = await queryOtp({
      query: PLAN_QUERY,
      variables: parsed.data,
    });
    const translated = translatePlanResponse(data as Parameters<typeof translatePlanResponse>[0]);
    return NextResponse.json({
      ...translated,
      meta: { queriedAt: new Date().toISOString(), otpLatencyMs: latencyMs },
    });
  } catch (err) {
    if (err instanceof OtpUnavailableError) {
      return NextResponse.json({ error: 'otp_unavailable' }, { status: 502 });
    }
    throw err;
  }
}
