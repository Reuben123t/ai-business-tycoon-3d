import { NextResponse } from 'next/server';

export async function parseJsonObject(
  request: Request
): Promise<
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response: NextResponse }
> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: 'INVALID_JSON',
          message: 'Request body must be a JSON object.',
        },
        { status: 400 }
      ),
    };
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: 'INVALID_JSON',
          message: 'Request body must be a JSON object.',
        },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed as Record<string, unknown> };
}

export function parseBoundedNumber(
  raw: unknown,
  fallback: number,
  min: number,
  max: number,
  rounding: 'floor' | 'round' | 'none' = 'none'
): number {
  if (
    raw === null ||
    raw === undefined ||
    typeof raw === 'boolean' ||
    typeof raw === 'object'
  ) {
    return fallback;
  }
  let num: number;
  if (typeof raw === 'number') {
    num = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    num = Number(trimmed);
  } else {
    return fallback;
  }

  if (!Number.isFinite(num)) {
    return fallback;
  }

  const clamped = Math.max(min, Math.min(max, num));
  if (rounding === 'floor') return Math.floor(clamped);
  if (rounding === 'round') return Math.round(clamped);
  return clamped;
}
