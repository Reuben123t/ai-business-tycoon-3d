import { NextResponse } from 'next/server';
import {
  getEmailById,
  getGameById,
  saveEmail,
  saveGame,
  withGameLock,
} from '@/lib/db/store';
import { applyEmailAction } from '@/lib/sim/emails';

export async function POST(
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

  const actionId = typeof body.actionId === 'string' ? body.actionId.trim() : '';
  const requestedGameId =
    typeof body.gameId === 'string' && body.gameId.trim()
      ? body.gameId.trim()
      : undefined;

  if (!actionId) {
    return NextResponse.json(
      { ok: false, error: 'MISSING_ACTION_ID', message: 'actionId is required.' },
      { status: 400 }
    );
  }

  try {
    const initialEmail = await getEmailById(id);
    if (!initialEmail) {
      return NextResponse.json(
        { ok: false, error: 'EMAIL_NOT_FOUND', message: 'Email not found.' },
        { status: 404 }
      );
    }

    if (requestedGameId && initialEmail.gameId !== requestedGameId) {
      return NextResponse.json(
        { ok: false, error: 'EMAIL_NOT_FOUND', message: 'Email does not belong to game.' },
        { status: 404 }
      );
    }

    const gameId = initialEmail.gameId;

    return await withGameLock(gameId, async () => {
      const [email, game] = await Promise.all([
        getEmailById(id),
        getGameById(gameId),
      ]);

      if (!email) {
        return NextResponse.json(
          { ok: false, error: 'EMAIL_NOT_FOUND', message: 'Email not found.' },
          { status: 404 }
        );
      }

      if (!game) {
        return NextResponse.json(
          { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
          { status: 404 }
        );
      }

      const result = applyEmailAction(game, email, actionId);
      if (!result.ok) {
        return NextResponse.json(
          { ok: false, error: result.error, message: result.message },
          { status: result.status }
        );
      }

      const [savedEmail, savedGame] = await Promise.all([
        saveEmail(result.email),
        saveGame(result.game),
      ]);

      return NextResponse.json({
        ok: true,
        email: savedEmail,
        game: savedGame,
        appliedAction: result.appliedAction,
      });
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'EMAIL_ACTION_FAILED',
        message: err instanceof Error ? err.message : 'Unable to execute email action.',
      },
      { status: 500 }
    );
  }
}
