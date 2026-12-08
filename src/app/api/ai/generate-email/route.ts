import { NextResponse } from 'next/server';
import { generateEmailWithAi, resolveAiConfig } from '@/lib/ai/providers';
import { getGameById, insertEmails } from '@/lib/db/store';
import { parseBoundedNumber, parseJsonObject } from '@/lib/http';
import { isValidBusinessType } from '@/lib/sim/catalog';
import { sanitizeTextField } from '@/lib/sim/economy';
import { generateFallbackEmail } from '@/lib/sim/emails';
import type { BusinessTypeId } from '@/lib/sim/types';

export async function POST(request: Request) {
  const parsedBody = await parseJsonObject(request);
  if (!parsedBody.ok) return parsedBody.response;
  const body = parsedBody.data;

  const gameId =
    typeof body.gameId === 'string' && body.gameId.trim()
      ? body.gameId.trim()
      : undefined;
  const allowFallback = body.allowFallback === true;

  try {
    const storedGame = gameId ? await getGameById(gameId) : null;
    if (gameId && !storedGame) {
      return NextResponse.json(
        { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
        { status: 404 }
      );
    }

    const businessType: BusinessTypeId = storedGame
      ? storedGame.businessType
      : isValidBusinessType(body.businessType)
        ? body.businessType
        : 'software';

    const businessName =
      storedGame?.businessName ||
      sanitizeTextField(body.businessName, 'Venture Corp', 80);

    const businessLevel = storedGame
      ? storedGame.businessLevel
      : parseBoundedNumber(body.businessLevel, 1, 1, 10000, 'floor');

    const cash = storedGame
      ? storedGame.cash
      : parseBoundedNumber(body.cash, 1000, 0, 1e14, 'none');
    const reputation = storedGame
      ? storedGame.reputation
      : parseBoundedNumber(body.reputation, 50, 0, 100, 'round');

    const promptContext =
      typeof body.promptContext === 'string' ? body.promptContext : undefined;

    const aiConfig = resolveAiConfig({
      provider: typeof body.provider === 'string' ? body.provider : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : null,
      headerApiKey: request.headers.get('x-ai-api-key'),
      baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : null,
      model: typeof body.model === 'string' ? body.model : null,
    });

    if (!aiConfig.ok) {
      if (aiConfig.error === 'NO_API_KEY' && allowFallback) {
        const fallbackEmail = generateFallbackEmail({
          gameId,
          businessType,
          businessName,
          businessLevel,
          cash,
          reputation,
          promptContext,
        });

        if (storedGame) {
          await insertEmails([fallbackEmail]);
        }

        return NextResponse.json({
          ok: true,
          mode: 'fallback',
          email: fallbackEmail,
        });
      }

      return NextResponse.json(
        {
          ok: false,
          error: aiConfig.error,
          message: aiConfig.message,
          ...(aiConfig.fallbackAvailable ? { fallbackAvailable: true } : {}),
        },
        { status: aiConfig.status }
      );
    }

    const aiResult = await generateEmailWithAi({
      config: aiConfig,
      gameId,
      businessType,
      businessName,
      businessLevel,
      cash,
      reputation,
      promptContext,
    });

    if (!aiResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: aiResult.error,
          message: aiResult.message,
        },
        { status: aiResult.status }
      );
    }

    if (storedGame) {
      await insertEmails([aiResult.email]);
    }

    return NextResponse.json({
      ok: true,
      mode: 'ai',
      provider: aiConfig.provider,
      email: aiResult.email,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'GENERATE_EMAIL_FAILED',
        message:
          err instanceof Error ? err.message : 'Unable to generate email.',
      },
      { status: 500 }
    );
  }
}
