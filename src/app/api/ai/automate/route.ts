import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { automateWithAi, resolveAiConfig } from '@/lib/ai/providers';
import {
  getGameById,
  listEmailsByGame,
  saveEmail,
  saveGame,
  withGameLock,
} from '@/lib/db/store';
import { isValidBusinessType } from '@/lib/sim/catalog';
import {
  createInitialGameState,
  enrichGameState,
  sanitizeTextField,
} from '@/lib/sim/economy';
import {
  applyEmailAction,
  executeAutomationWorkAction,
  runDeterministicAutomation,
} from '@/lib/sim/emails';
import type {
  AutomationEmailDecision,
  AutomationLogEntry,
  AutomationPolicy,
  AutomationWorkAction,
  EmailActionOption,
  EmailRecord,
} from '@/lib/sim/types';

function parsePolicy(raw: unknown): AutomationPolicy {
  if (raw === 'growth' || raw === 'conservative' || raw === 'balanced') {
    return raw;
  }
  return 'balanced';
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

  const gameId =
    typeof body.gameId === 'string' && body.gameId.trim()
      ? body.gameId.trim()
      : undefined;
  const policy = parsePolicy(body.policy);
  const allowFallback = body.allowFallback === true;

  const aiConfig = resolveAiConfig({
    provider: typeof body.provider === 'string' ? body.provider : undefined,
    apiKey: typeof body.apiKey === 'string' ? body.apiKey : null,
    headerApiKey: request.headers.get('x-ai-api-key'),
    baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : null,
    model: typeof body.model === 'string' ? body.model : null,
  });

  if (!aiConfig.ok && !(aiConfig.error === 'NO_API_KEY' && allowFallback)) {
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

  try {
    // Stateless unit-test mode when gameId is omitted
    if (!gameId) {
      const businessType = isValidBusinessType(body.businessType)
        ? body.businessType
        : 'software';
      const businessName = sanitizeTextField(
        body.businessName,
        'Venture Corp',
        80
      );
      const cash = Number.isFinite(Number(body.cash)) ? Number(body.cash) : 1000;
      const reputation = Number.isFinite(Number(body.reputation))
        ? Number(body.reputation)
        : 50;
      const unreadEmails = Array.isArray(body.unreadEmails)
        ? (body.unreadEmails as EmailRecord[])
        : [];

      if (aiConfig.ok) {
        const aiRes = await automateWithAi({
          config: aiConfig,
          businessType,
          businessName,
          cash,
          reputation,
          unreadEmails,
          policy,
        });
        if (!aiRes.ok) {
          return NextResponse.json(
            { ok: false, error: aiRes.error, message: aiRes.message },
            { status: aiRes.status }
          );
        }
        return NextResponse.json({
          ok: true,
          mode: 'ai',
          provider: aiConfig.provider,
          decisions: aiRes.decisions,
          workAction: aiRes.workAction,
        });
      }

      const syntheticGame = enrichGameState({
        ...createInitialGameState({ businessType, businessName }),
        cash,
        reputation,
      });
      const fallback = runDeterministicAutomation({
        game: syntheticGame,
        unreadEmails,
        policy,
      });
      return NextResponse.json({
        ok: true,
        mode: 'fallback',
        decisions: fallback.decisions,
        workAction: fallback.workAction,
      });
    }

    // Authoritative server execution under per-gameId lock
    return await withGameLock(gameId, async () => {
      const game = await getGameById(gameId);
      if (!game) {
        return NextResponse.json(
          { ok: false, error: 'GAME_NOT_FOUND', message: 'Game not found.' },
          { status: 404 }
        );
      }

      const allEmails = await listEmailsByGame(gameId);
      const pendingEmails = allEmails.filter(
        (e) =>
          e.direction === 'inbound' &&
          (e.status === 'unread' || e.status === 'read') &&
          e.actionOptions.length > 0
      );

      let mode: 'ai' | 'fallback' = 'fallback';
      let providerUsed: string | undefined;
      let decisions: AutomationEmailDecision[] = [];
      let workAction: AutomationWorkAction = { type: 'tick' };

      if (aiConfig.ok) {
        const aiRes = await automateWithAi({
          config: aiConfig,
          businessType: game.businessType,
          businessName: game.businessName,
          cash: game.cash,
          reputation: game.reputation,
          unreadEmails: pendingEmails,
          policy,
        });
        if (!aiRes.ok) {
          return NextResponse.json(
            { ok: false, error: aiRes.error, message: aiRes.message },
            { status: aiRes.status }
          );
        }
        mode = 'ai';
        providerUsed = aiConfig.provider;
        decisions = aiRes.decisions;
        workAction = aiRes.workAction;
      } else {
        const fallbackRes = runDeterministicAutomation({
          game,
          unreadEmails: pendingEmails,
          policy,
        });
        decisions = fallbackRes.decisions;
        workAction = fallbackRes.workAction;
      }

      let currentGame = game;
      const pendingById = new Map(pendingEmails.map((e) => [e.id, e]));
      const handledEmailIds = new Set<string>();
      const appliedActions: Array<{
        emailId: string;
        subject: string;
        actionId: string;
        label: string;
        cashDelta: number;
        reputationDelta: number;
      }> = [];

      for (const decision of decisions) {
        if (handledEmailIds.has(decision.emailId)) continue;
        const email = pendingById.get(decision.emailId);
        if (!email) continue;

        let outcome = applyEmailAction(currentGame, email, decision.actionId);
        if (!outcome.ok) {
          const fallbackOption = email.actionOptions.find((opt) => {
            if (opt.cashDelta < 0 && opt.requiresFunds === true) {
              return currentGame.cash + opt.cashDelta >= 0;
            }
            return true;
          });
          if (!fallbackOption) continue;
          outcome = applyEmailAction(currentGame, email, fallbackOption.id);
          if (!outcome.ok) continue;
        }

        handledEmailIds.add(email.id);
        await saveEmail(outcome.email);
        currentGame = outcome.game;

        const chosen: EmailActionOption = outcome.appliedAction;
        appliedActions.push({
          emailId: email.id,
          subject: email.subject,
          actionId: chosen.id,
          label: chosen.label,
          cashDelta: chosen.cashDelta,
          reputationDelta: chosen.reputationDelta,
        });
      }

      const workExec = executeAutomationWorkAction(currentGame, workAction);
      currentGame = workExec.game;

      const logEntry: AutomationLogEntry = {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        mode,
        ...(providerUsed ? { provider: providerUsed } : {}),
        summary: `${mode === 'ai' ? `AI (${providerUsed})` : 'Rule Engine'} [${policy}]: ${appliedActions.length} email(s) handled; ${workExec.summary}`,
        actionsTaken: appliedActions.map((a) => `${a.subject}: ${a.label}`),
        workAction: workExec.summary,
      };

      const updatedGame = enrichGameState({
        ...currentGame,
        automationLog: [logEntry, ...currentGame.automationLog].slice(0, 30),
        updatedAt: new Date().toISOString(),
      });

      const [savedGame, updatedEmails] = await Promise.all([
        saveGame(updatedGame),
        listEmailsByGame(gameId),
      ]);

      return NextResponse.json({
        ok: true,
        mode,
        ...(providerUsed ? { provider: providerUsed } : {}),
        decisions,
        appliedActions,
        workActionResult: workExec.summary,
        game: savedGame,
        emails: updatedEmails,
      });
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: 'AUTOMATION_FAILED',
        message:
          err instanceof Error ? err.message : 'Unable to run automation.',
      },
      { status: 500 }
    );
  }
}
