import { NextResponse } from 'next/server';
import { createGameRecord } from '@/lib/db/store';
import { isValidBusinessType } from '@/lib/sim/catalog';
import { createInitialGameState } from '@/lib/sim/economy';
import { createStarterEmailsForGame } from '@/lib/sim/emails';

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

  const businessType = body.businessType;
  if (!isValidBusinessType(businessType)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'INVALID_BUSINESS_TYPE',
        message:
          'businessType must be one of: software, finance, investments, bank, college, ai_lab, custom.',
      },
      { status: 400 }
    );
  }

  try {
    const initialGame = createInitialGameState({
      playerHandle:
        typeof body.playerHandle === 'string' ? body.playerHandle : undefined,
      businessType,
      businessName:
        typeof body.businessName === 'string' ? body.businessName : undefined,
      customFocus:
        typeof body.customFocus === 'string' ? body.customFocus : null,
    });

    const starterEmails = createStarterEmailsForGame(initialGame);
    const persisted = await createGameRecord(initialGame, starterEmails);

    return NextResponse.json(
      {
        ok: true,
        game: persisted.game,
        emails: persisted.emails,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'CREATE_GAME_FAILED',
        message: err instanceof Error ? err.message : 'Unable to create game.',
      },
      { status: 500 }
    );
  }
}
