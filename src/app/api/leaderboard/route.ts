import { NextResponse } from 'next/server';
import {
  getGameById,
  getPersistenceMode,
  listLeaderboard,
  upsertLeaderboardRow,
} from '@/lib/db/store';
import {
  buildLeaderboardRowFromGame,
  buildStatelessLeaderboardRow,
  validateHandle,
} from '@/lib/sim/leaderboard';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawLimit = Number(searchParams.get('limit') ?? 25);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(100, Math.floor(rawLimit)))
    : 25;

  try {
    const entries = await listLeaderboard(limit);
    return NextResponse.json({
      ok: true,
      persistenceMode: getPersistenceMode(),
      entries,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'LEADERBOARD_LOAD_FAILED',
        message:
          err instanceof Error ? err.message : 'Unable to load leaderboard.',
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

  const handleCheck = validateHandle(body.handle);
  if (!handleCheck.ok) {
    return NextResponse.json(
      { ok: false, error: handleCheck.error, message: handleCheck.message },
      { status: 400 }
    );
  }

  const gameId =
    typeof body.gameId === 'string' && body.gameId.trim()
      ? body.gameId.trim()
      : null;

  try {
    let rowToSave;

    if (gameId) {
      const game = await getGameById(gameId);
      if (!game) {
        return NextResponse.json(
          { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
          { status: 404 }
        );
      }
      rowToSave = buildLeaderboardRowFromGame(game, handleCheck.handle);
    } else {
      const stateless = buildStatelessLeaderboardRow({
        handle: handleCheck.handle,
        businessType: body.businessType,
        businessName: body.businessName,
        netWorth: body.netWorth,
        cash: body.cash,
        businessLevel: body.businessLevel,
      });
      if (!stateless.ok) {
        return NextResponse.json(
          { ok: false, error: stateless.error, message: stateless.message },
          { status: 400 }
        );
      }
      rowToSave = stateless.row;
    }

    const saved = await upsertLeaderboardRow(rowToSave);
    const leaderboard = await listLeaderboard(50);
    const rankedEntry =
      leaderboard.find((e) => e.id === saved.id) ??
      leaderboard.find((e) => gameId && e.gameId === gameId) ?? {
        ...saved,
        rank: leaderboard.length + 1,
      };

    return NextResponse.json(
      {
        ok: true,
        entry: rankedEntry,
        leaderboard,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'LEADERBOARD_SUBMIT_FAILED',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to submit leaderboard score.',
      },
      { status: 500 }
    );
  }
}
