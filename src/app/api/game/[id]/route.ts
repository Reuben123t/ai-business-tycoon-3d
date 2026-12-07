import { NextResponse } from 'next/server';
import {
  getGameById,
  listEmailsByGame,
  saveGame,
  withGameLock,
} from '@/lib/db/store';
import {
  advanceSimulationTick,
  enrichGameState,
  purchaseUpgrade,
  sanitizeTextField,
} from '@/lib/sim/economy';
import { buyAsset, sellAsset } from '@/lib/sim/investments';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  try {
    const game = await getGameById(id);
    if (!game) {
      return NextResponse.json(
        { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
        { status: 404 }
      );
    }

    const emails = await listEmailsByGame(id);
    return NextResponse.json({ ok: true, game, emails });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'LOAD_GAME_FAILED',
        message: err instanceof Error ? err.message : 'Unable to load game.',
      },
      { status: 500 }
    );
  }
}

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

  const action = body.action;
  if (typeof action !== 'string') {
    return NextResponse.json(
      { ok: false, error: 'INVALID_ACTION', message: 'Missing action field.' },
      { status: 400 }
    );
  }

  try {
    return await withGameLock(id, async () => {
      const game = await getGameById(id);
      if (!game) {
        return NextResponse.json(
          { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
          { status: 404 }
        );
      }

      if (action === 'tick') {
        const result = advanceSimulationTick(game);
        const saved = await saveGame(result.state);
        return NextResponse.json({
          ok: true,
          game: saved,
          summary: result.summary,
        });
      }

      if (action === 'upgrade') {
        const track = typeof body.track === 'string' ? body.track : '';
        const result = purchaseUpgrade(game, track);
        if (!result.ok) {
          return NextResponse.json(
            { ok: false, error: result.error, message: result.message },
            { status: 400 }
          );
        }
        const saved = await saveGame(result.state);
        return NextResponse.json({
          ok: true,
          game: saved,
          summary: {
            track: result.track,
            newTier: result.newTier,
            cost: result.cost,
          },
        });
      }

      if (action === 'buy_asset') {
        const instrumentId =
          typeof body.instrumentId === 'string' ? body.instrumentId : '';
        if (
          typeof body.shares !== 'number' ||
          !Number.isSafeInteger(body.shares) ||
          body.shares < 1
        ) {
          return NextResponse.json(
            {
              ok: false,
              error: 'INVALID_QUANTITY',
              message: 'Shares must be a positive whole integer.',
            },
            { status: 400 }
          );
        }
        const result = buyAsset(game, instrumentId, body.shares);
        if (!result.ok) {
          return NextResponse.json(
            { ok: false, error: result.error, message: result.message },
            { status: 400 }
          );
        }
        const saved = await saveGame(result.state);
        return NextResponse.json({
          ok: true,
          game: saved,
          summary: {
            instrumentId: result.instrumentId,
            shares: result.shares,
            unitPrice: result.unitPrice,
            totalAmount: result.totalAmount,
          },
        });
      }

      if (action === 'sell_asset') {
        const instrumentId =
          typeof body.instrumentId === 'string' ? body.instrumentId : '';
        if (
          typeof body.shares !== 'number' ||
          !Number.isSafeInteger(body.shares) ||
          body.shares < 1
        ) {
          return NextResponse.json(
            {
              ok: false,
              error: 'INVALID_QUANTITY',
              message: 'Shares must be a positive whole integer.',
            },
            { status: 400 }
          );
        }
        const result = sellAsset(game, instrumentId, body.shares);
        if (!result.ok) {
          return NextResponse.json(
            { ok: false, error: result.error, message: result.message },
            { status: 400 }
          );
        }
        const saved = await saveGame(result.state);
        return NextResponse.json({
          ok: true,
          game: saved,
          summary: {
            instrumentId: result.instrumentId,
            shares: result.shares,
            unitPrice: result.unitPrice,
            totalAmount: result.totalAmount,
          },
        });
      }

      if (action === 'update_profile') {
        const nextHandle =
          typeof body.playerHandle === 'string'
            ? sanitizeTextField(body.playerHandle, game.playerHandle, 24)
            : game.playerHandle;
        const nextName =
          typeof body.businessName === 'string'
            ? sanitizeTextField(body.businessName, game.businessName, 48)
            : game.businessName;

        const updated = enrichGameState({
          ...game,
          playerHandle: nextHandle,
          businessName: nextName,
          updatedAt: new Date().toISOString(),
        });
        const saved = await saveGame(updated);
        return NextResponse.json({
          ok: true,
          game: saved,
          summary: {
            playerHandle: saved.playerHandle,
            businessName: saved.businessName,
          },
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: 'UNSUPPORTED_ACTION',
          message: `Unsupported action: ${action}`,
        },
        { status: 400 }
      );
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'UPDATE_GAME_FAILED',
        message: err instanceof Error ? err.message : 'Unable to update game.',
      },
      { status: 500 }
    );
  }
}
