import { NextResponse } from 'next/server';
import { markEmailRead } from '@/lib/db/store';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
      { status: 400 }
    );
  }

  if (body.status !== 'read') {
    return NextResponse.json(
      {
        ok: false,
        error: 'INVALID_STATUS',
        message: 'PATCH /api/emails/[id] only supports status: "read".',
      },
      { status: 400 }
    );
  }

  const gameId =
    typeof body.gameId === 'string' && body.gameId.trim()
      ? body.gameId.trim()
      : undefined;

  try {
    const email = await markEmailRead(id, gameId);
    if (!email) {
      return NextResponse.json(
        { ok: false, error: 'EMAIL_NOT_FOUND', message: 'Email not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, email });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'UPDATE_EMAIL_FAILED',
        message: err instanceof Error ? err.message : 'Unable to update email.',
      },
      { status: 500 }
    );
  }
}
