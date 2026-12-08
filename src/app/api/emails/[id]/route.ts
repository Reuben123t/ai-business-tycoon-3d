import { NextResponse } from 'next/server';
import { markEmailRead } from '@/lib/db/store';
import { parseJsonObject } from '@/lib/http';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  const parsedBody = await parseJsonObject(request);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;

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
