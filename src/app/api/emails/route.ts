import { NextResponse } from 'next/server';
import {
  getGameById,
  insertEmails,
  listEmailsByGame,
} from '@/lib/db/store';
import { createOutboundAndReplyEmails } from '@/lib/sim/emails';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const gameId = searchParams.get('gameId')?.trim();

  if (!gameId) {
    return NextResponse.json(
      {
        ok: false,
        error: 'MISSING_GAME_ID',
        message: 'Query parameter gameId is required.',
      },
      { status: 400 }
    );
  }

  try {
    const game = await getGameById(gameId);
    if (!game) {
      return NextResponse.json(
        { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
        { status: 404 }
      );
    }

    const emails = await listEmailsByGame(gameId);
    return NextResponse.json({ ok: true, emails });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'LIST_EMAILS_FAILED',
        message: err instanceof Error ? err.message : 'Unable to fetch emails.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
      { status: 400 }
    );
  }

  const gameId = typeof body.gameId === 'string' ? body.gameId.trim() : '';
  const recipient = typeof body.recipient === 'string' ? body.recipient.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const emailBody = typeof body.body === 'string' ? body.body.trim() : '';
  const triggerReply = body.triggerReply !== false;

  if (!gameId || !recipient || !subject || !emailBody) {
    return NextResponse.json(
      {
        ok: false,
        error: 'INVALID_EMAIL_PAYLOAD',
        message: 'gameId, recipient, subject, and body are all required.',
      },
      { status: 400 }
    );
  }

  try {
    const game = await getGameById(gameId);
    if (!game) {
      return NextResponse.json(
        { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
        { status: 404 }
      );
    }

    const { outboundEmail, replyEmail } = createOutboundAndReplyEmails(game, {
      recipient,
      subject,
      body: emailBody,
      triggerReply,
    });

    const toInsert = replyEmail ? [outboundEmail, replyEmail] : [outboundEmail];
    await insertEmails(toInsert);

    return NextResponse.json(
      {
        ok: true,
        email: outboundEmail,
        replyEmail,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'SEND_EMAIL_FAILED',
        message: err instanceof Error ? err.message : 'Unable to send email.',
      },
      { status: 500 }
    );
  }
}
