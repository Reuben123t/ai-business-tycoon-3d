import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as gameCreatePost } from '@/app/api/game/route';
import {
  GET as gameGet,
  PATCH as gamePatch,
} from '@/app/api/game/[id]/route';
import {
  GET as emailsGet,
  POST as emailsPost,
} from '@/app/api/emails/route';
import { PATCH as emailPatch } from '@/app/api/emails/[id]/route';
import { POST as emailActPost } from '@/app/api/emails/[id]/act/route';
import { POST as aiGenerateEmailPost } from '@/app/api/ai/generate-email/route';
import { POST as aiAutomatePost } from '@/app/api/ai/automate/route';
import {
  GET as leaderboardGet,
  POST as leaderboardPost,
} from '@/app/api/leaderboard/route';
import { validateOpenAiCompatibleBaseUrl } from '@/lib/ai/providers';

function makeJsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>
): Request {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(headers ?? {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

const ENV_KEYS_TO_CLEAR = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'AI_PROVIDER',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
  'ANTHROPIC_API_KEY',
  'AI_BASE_URL',
  'AI_MODEL',
] as const;

let savedEnv: Record<string, string | undefined> = {};

describe('API Route Integration Tests (Memory Persistence + Mocked AI Fetch)', () => {
  beforeEach(() => {
    savedEnv = {};
    for (const key of ENV_KEYS_TO_CLEAR) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    globalThis.__aiBizMemoryStore = undefined;
    globalThis.__aiBizGameLocks = undefined;
    vi.restoreAllMocks();
  });

  afterEach(() => {
    for (const key of ENV_KEYS_TO_CLEAR) {
      if (savedEnv[key] !== undefined) {
        process.env[key] = savedEnv[key];
      } else {
        delete process.env[key];
      }
    }
    vi.unstubAllGlobals();
  });

  it('GET /api/health reports ok and memory persistence mode when Supabase env is cleared', async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.persistenceMode).toBe('memory');
  });

  it('POST/GET/PATCH /api/game handles lifecycle, $1,000 start, 3 emails, upgrades, investments, and validation', async () => {
    const badRes = await gameCreatePost(
      makeJsonRequest('http://localhost/api/game', 'POST', {
        businessType: 'invalid_type',
      })
    );
    expect(badRes.status).toBe(400);

    const createRes = await gameCreatePost(
      makeJsonRequest('http://localhost/api/game', 'POST', {
        playerHandle: 'FounderMax',
        businessType: 'software',
        businessName: 'NovaSaaS',
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    expect(created.ok).toBe(true);
    expect(created.game.cash).toBe(1000);
    expect(created.game.netWorth).toBe(1000);
    expect(created.game.businessType).toBe('software');
    expect(created.game.businessName).toBe('NovaSaaS');
    expect(created.emails).toHaveLength(3);

    const gameId = created.game.id as string;

    const notFoundGet = await gameGet(
      new Request('http://localhost/api/game/missing-id'),
      { params: Promise.resolve({ id: 'missing-id' }) }
    );
    expect(notFoundGet.status).toBe(404);

    const loadRes = await gameGet(
      new Request(`http://localhost/api/game/${gameId}`),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(loadRes.status).toBe(200);
    const loaded = await loadRes.json();
    expect(loaded.game.id).toBe(gameId);
    expect(loaded.emails).toHaveLength(3);

    // Tick
    const tickRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'tick',
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(tickRes.status).toBe(200);
    const ticked = await tickRes.json();
    expect(ticked.game.tickCount).toBe(1);
    expect(ticked.game.cash).toBe(1065);

    // Upgrade talent (cost $250 -> cash $815)
    const upgRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'upgrade',
        track: 'talent',
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(upgRes.status).toBe(200);
    const upgraded = await upgRes.json();
    expect(upgraded.game.upgrades.talent).toBe(1);
    expect(upgraded.game.cash).toBe(815);

    // Buy 2 shares of index_etf
    const buyRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'buy_asset',
        instrumentId: 'index_etf',
        shares: 2,
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(buyRes.status).toBe(200);
    const bought = await buyRes.json();
    expect(bought.game.portfolio.index_etf.shares).toBe(2);
    expect(bought.game.cash).toBeLessThan(815);

    // Sell 1 share of index_etf
    const sellRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'sell_asset',
        instrumentId: 'index_etf',
        shares: 1,
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(sellRes.status).toBe(200);
    const sold = await sellRes.json();
    expect(sold.game.portfolio.index_etf.shares).toBe(1);

    // Invalid actions
    const badActionRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'hack_cash',
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(badActionRes.status).toBe(400);

    const badShareRes = await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'buy_asset',
        instrumentId: 'index_etf',
        shares: 0.5,
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    expect(badShareRes.status).toBe(400);
  });

  it('Email routes support GET, PATCH read, POST compose+reply, and POST /act with 409 idempotency and 400 INSUFFICIENT_FUNDS', async () => {
    const createRes = await gameCreatePost(
      makeJsonRequest('http://localhost/api/game', 'POST', {
        businessType: 'college',
        businessName: 'Apex University',
      })
    );
    const created = await createRes.json();
    const gameId = created.game.id as string;

    // Missing gameId -> 400
    const missingGet = await emailsGet(new Request('http://localhost/api/emails'));
    expect(missingGet.status).toBe(400);

    // Fetch emails
    const listRes = await emailsGet(
      new Request(`http://localhost/api/emails?gameId=${gameId}`)
    );
    expect(listRes.status).toBe(200);
    const listed = await listRes.json();
    expect(listed.emails).toHaveLength(3);

    const firstEmail = listed.emails[0];
    // Mark as read
    const readRes = await emailPatch(
      makeJsonRequest(`http://localhost/api/emails/${firstEmail.id}`, 'PATCH', {
        gameId,
        status: 'read',
      }),
      { params: Promise.resolve({ id: firstEmail.id }) }
    );
    expect(readRes.status).toBe(200);
    expect((await readRes.json()).email.status).toBe('read');

    // Act on firstEmail (first positive action)
    const positiveOption = firstEmail.actionOptions.find(
      (o: { cashDelta: number }) => o.cashDelta > 0
    );
    const actRes = await emailActPost(
      makeJsonRequest(
        `http://localhost/api/emails/${firstEmail.id}/act`,
        'POST',
        { gameId, actionId: positiveOption.id }
      ),
      { params: Promise.resolve({ id: firstEmail.id }) }
    );
    expect(actRes.status).toBe(200);
    const acted = await actRes.json();
    expect(acted.email.status).toBe('acted');
    expect(acted.game.cash).toBe(1000 + positiveOption.cashDelta);

    // Idempotency guard -> 409 ALREADY_ACTED
    const repeatActRes = await emailActPost(
      makeJsonRequest(
        `http://localhost/api/emails/${firstEmail.id}/act`,
        'POST',
        { gameId, actionId: positiveOption.id }
      ),
      { params: Promise.resolve({ id: firstEmail.id }) }
    );
    expect(repeatActRes.status).toBe(409);
    const repeatJson = await repeatActRes.json();
    expect(repeatJson.error).toBe('ALREADY_ACTED');

    // Status cannot regress from 'acted' to 'read'
    const regressRes = await emailPatch(
      makeJsonRequest(`http://localhost/api/emails/${firstEmail.id}`, 'PATCH', {
        gameId,
        status: 'read',
      }),
      { params: Promise.resolve({ id: firstEmail.id }) }
    );
    expect((await regressRes.json()).email.status).toBe('acted');

    // Compose outbound email -> triggers reply
    const composeRes = await emailsPost(
      makeJsonRequest('http://localhost/api/emails', 'POST', {
        gameId,
        recipient: 'partner@edu-grant.example',
        subject: 'Research Alliance',
        body: 'Let us collaborate on a robotics lab.',
      })
    );
    expect(composeRes.status).toBe(201);
    const composed = await composeRes.json();
    expect(composed.email.direction).toBe('outbound');
    expect(composed.email.status).toBe('sent');
    expect(composed.replyEmail).toBeTruthy();
    expect(composed.replyEmail.direction).toBe('inbound');

    // Spend cash down so INSUFFICIENT_FUNDS triggers on requiresFunds email action
    // First buy 3 venture_fund shares ($400 each -> wait cash is ~1045-1310)
    await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
        action: 'buy_asset',
        instrumentId: 'venture_fund',
        shares: 2,
      }),
      { params: Promise.resolve({ id: gameId }) }
    );
    // Buy index_etf until cash < 100
    let currentGame = (
      await (
        await gameGet(new Request(`http://localhost/api/game/${gameId}`), {
          params: Promise.resolve({ id: gameId }),
        })
      ).json()
    ).game;
    while (currentGame.cash >= 100) {
      const r = await gamePatch(
        makeJsonRequest(`http://localhost/api/game/${gameId}`, 'PATCH', {
          action: 'buy_asset',
          instrumentId: 'index_etf',
          shares: 1,
        }),
        { params: Promise.resolve({ id: gameId }) }
      );
      currentGame = (await r.json()).game;
    }

    const costlyOption = composed.replyEmail.actionOptions.find(
      (o: { requiresFunds?: boolean }) => o.requiresFunds === true
    );
    const fundsErrRes = await emailActPost(
      makeJsonRequest(
        `http://localhost/api/emails/${composed.replyEmail.id}/act`,
        'POST',
        { gameId, actionId: costlyOption.id }
      ),
      { params: Promise.resolve({ id: composed.replyEmail.id }) }
    );
    expect(fundsErrRes.status).toBe(400);
    expect((await fundsErrRes.json()).error).toBe('INSUFFICIENT_FUNDS');
  });

  it('AI routes handle missing key (400), invalid key (401), fallback (200), mocked OpenAI/Gemini (200), and leak-free responses', async () => {
    const createRes = await gameCreatePost(
      makeJsonRequest('http://localhost/api/game', 'POST', {
        businessType: 'ai_lab',
        businessName: 'DeepCore AI',
      })
    );
    const { game } = await createRes.json();

    // 1. No API key (and whitespace-only key) -> 400 NO_API_KEY
    const noKeyGen = await aiGenerateEmailPost(
      makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
        gameId: game.id,
        apiKey: '   ',
      })
    );
    expect(noKeyGen.status).toBe(400);
    expect((await noKeyGen.json()).error).toBe('NO_API_KEY');

    const noKeyAuto = await aiAutomatePost(
      makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
        gameId: game.id,
        policy: 'balanced',
      })
    );
    expect(noKeyAuto.status).toBe(400);
    expect((await noKeyAuto.json()).error).toBe('NO_API_KEY');

    // 2. Fallback mode -> 200
    const fallbackGen = await aiGenerateEmailPost(
      makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
        gameId: game.id,
        allowFallback: true,
        promptContext: 'Enterprise GPU leasing',
      })
    );
    expect(fallbackGen.status).toBe(200);
    const fbGenJson = await fallbackGen.json();
    expect(fbGenJson.mode).toBe('fallback');
    expect(fbGenJson.email.actionOptions.length).toBeGreaterThan(0);

    // 3. Invalid OpenAI key (401 upstream) -> 401 INVALID_API_KEY without leaking key
    const secretOpenAiKey = 'sk-test-secret-do-not-leak-12345';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: { message: `Incorrect API key provided: ${secretOpenAiKey}` },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const invalidOpenAiRes = await aiGenerateEmailPost(
      makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
        gameId: game.id,
        provider: 'openai',
        apiKey: secretOpenAiKey,
      })
    );
    expect(invalidOpenAiRes.status).toBe(401);
    const invalidOpenAiText = await invalidOpenAiRes.text();
    expect(JSON.parse(invalidOpenAiText).error).toBe('INVALID_API_KEY');
    expect(invalidOpenAiText).not.toContain(secretOpenAiKey);

    // 4. Gemini 400 API_KEY_INVALID -> mapped to 401 INVALID_API_KEY without leaking key
    const secretGeminiKey = 'AIzaSyFakeSecretGeminiKey99999';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            error: {
              code: 400,
              status: 'INVALID_ARGUMENT',
              message: 'API key not valid. Please pass a valid API key.',
              details: [{ reason: 'API_KEY_INVALID' }],
            },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const invalidGeminiRes = await aiAutomatePost(
      makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
        gameId: game.id,
        provider: 'gemini',
        apiKey: secretGeminiKey,
      })
    );
    expect(invalidGeminiRes.status).toBe(401);
    const invalidGeminiText = await invalidGeminiRes.text();
    expect(JSON.parse(invalidGeminiText).error).toBe('INVALID_API_KEY');
    expect(invalidGeminiText).not.toContain(secretGeminiKey);

    // 5. Valid mocked OpenAI response for generate-email -> persists email & returns 200
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    sender: 'ai-partner@compute.example',
                    subject: 'Inference Cluster Offer',
                    body: 'We can license your reasoning models.',
                    category: 'opportunity',
                    actionOptions: [
                      {
                        id: 'sign_license',
                        label: 'Sign License (+$300)',
                        cashDelta: 300,
                        reputationDelta: 5,
                        summary: 'Signed inference deal.',
                        requiresFunds: false,
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const okGenRes = await aiGenerateEmailPost(
      makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
        gameId: game.id,
        provider: 'openai',
        apiKey: secretOpenAiKey,
      })
    );
    expect(okGenRes.status).toBe(200);
    const okGenText = await okGenRes.text();
    const okGenJson = JSON.parse(okGenText);
    expect(okGenJson.mode).toBe('ai');
    expect(okGenJson.provider).toBe('openai');
    expect(okGenJson.email.aiGenerated).toBe(true);
    expect(okGenText).not.toContain(secretOpenAiKey);

    // 6. Valid mocked Gemini response for /api/ai/automate -> authoritative DB update
    const preEmailsRes = await emailsGet(
      new Request(`http://localhost/api/emails?gameId=${game.id}`)
    );
    const preEmails = (await preEmailsRes.json()).emails;
    const targetEmail = preEmails[0];

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        decisions: [
                          {
                            emailId: targetEmail.id,
                            actionId: targetEmail.actionOptions[0].id,
                            reason: 'Best ROI under balanced policy',
                          },
                        ],
                        workAction: {
                          type: 'tick',
                          reason: 'Collect operating tick revenue',
                        },
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const okAutoRes = await aiAutomatePost(
      makeJsonRequest(
        'http://localhost/api/ai/automate',
        'POST',
        {
          gameId: game.id,
          provider: 'gemini',
          policy: 'balanced',
        },
        { 'x-ai-api-key': secretGeminiKey }
      )
    );
    expect(okAutoRes.status).toBe(200);
    const okAutoText = await okAutoRes.text();
    const okAutoJson = JSON.parse(okAutoText);
    expect(okAutoJson.mode).toBe('ai');
    expect(okAutoJson.provider).toBe('gemini');
    expect(okAutoJson.appliedActions).toHaveLength(1);
    expect(okAutoJson.game.tickCount).toBe(1);
    expect(okAutoJson.game.automationLog.length).toBeGreaterThanOrEqual(1);
    expect(okAutoText).not.toContain(secretGeminiKey);

    // 7. Fallback automation run on remaining unread emails
    const fbAutoRes = await aiAutomatePost(
      makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
        gameId: game.id,
        policy: 'growth',
        allowFallback: true,
      })
    );
    expect(fbAutoRes.status).toBe(200);
    const fbAutoJson = await fbAutoRes.json();
    expect(fbAutoJson.mode).toBe('fallback');
    expect(fbAutoJson.appliedActions.length).toBeGreaterThanOrEqual(1);
  });

  it('SSRF guard blocks private IPv4, IPv6, metadata, .local, .internal, and insecure URLs', async () => {
    const blockedUrls = [
      'http://169.254.169.254/latest/meta-data',
      'https://10.0.0.5/v1',
      'https://172.16.0.1/v1',
      'https://192.168.1.10/v1',
      'https://0.0.0.0/v1',
      'https://[::1]:8080/v1',
      'https://[fc00::1]/v1',
      'https://[fe80::1]/v1',
      'https://internal-llm.local/v1',
      'https://metadata.google.internal/v1',
      'http://api.example.com/v1',
      'ftp://api.example.com/v1',
    ];

    for (const url of blockedUrls) {
      const check = validateOpenAiCompatibleBaseUrl(url);
      expect(check.ok, `Expected ${url} to be blocked`).toBe(false);

      const routeRes = await aiGenerateEmailPost(
        makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
          provider: 'openai-compatible',
          apiKey: 'sk-custom',
          baseUrl: url,
        })
      );
      expect(routeRes.status).toBe(400);
      expect((await routeRes.json()).error).toBe('INVALID_PROVIDER_CONFIG');
    }

    expect(validateOpenAiCompatibleBaseUrl('https://openrouter.ai/api/v1').ok).toBe(
      true
    );
  });

  it('Leaderboard routes enforce handle validation, authoritative gameId lookup, 404, upsert, and #1 ranking', async () => {
    // Invalid handle -> 400
    const badHandleRes = await leaderboardPost(
      makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
        handle: 'x',
        netWorth: 1000,
        cash: 1000,
        businessLevel: 1,
      })
    );
    expect(badHandleRes.status).toBe(400);

    // Unknown gameId -> 404
    const missingGameRes = await leaderboardPost(
      makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
        gameId: '00000000-0000-0000-0000-000000000000',
        handle: 'ValidFounder',
      })
    );
    expect(missingGameRes.status).toBe(404);

    // Create two games and advance one
    const g1 = (
      await (
        await gameCreatePost(
          makeJsonRequest('http://localhost/api/game', 'POST', {
            businessType: 'software',
            businessName: 'StarterSoft',
          })
        )
      ).json()
    ).game;

    const g2 = (
      await (
        await gameCreatePost(
          makeJsonRequest('http://localhost/api/game', 'POST', {
            businessType: 'investments',
            businessName: 'WhaleCapital',
          })
        )
      ).json()
    ).game;

    // Advance g2 by 3 ticks so its netWorth > g1
    for (let i = 0; i < 3; i++) {
      await gamePatch(
        makeJsonRequest(`http://localhost/api/game/${g2.id}`, 'PATCH', {
          action: 'tick',
        }),
        { params: Promise.resolve({ id: g2.id }) }
      );
    }

    // Attempt to spoof netWorth on g1 -> server ignores client netWorth and uses authoritative $1,000
    const sub1Res = await leaderboardPost(
      makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
        gameId: g1.id,
        handle: 'SpoofAttempt',
        netWorth: 9999999,
        cash: 9999999,
        businessLevel: 99,
      })
    );
    expect(sub1Res.status).toBe(201);
    const sub1 = await sub1Res.json();
    expect(sub1.entry.netWorth).toBe(1000);
    expect(sub1.entry.cash).toBe(1000);
    expect(sub1.entry.businessLevel).toBe(1);

    // Submit g2 -> becomes #1
    const sub2Res = await leaderboardPost(
      makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
        gameId: g2.id,
        handle: 'WhaleKing',
      })
    );
    expect(sub2Res.status).toBe(201);
    const sub2 = await sub2Res.json();
    expect(sub2.entry.rank).toBe(1);
    expect(sub2.leaderboard[0].handle).toBe('WhaleKing');
    expect(sub2.leaderboard[1].handle).toBe('SpoofAttempt');

    // GET /api/leaderboard returns ranked entries
    const getLbRes = await leaderboardGet(
      new Request('http://localhost/api/leaderboard?limit=10')
    );
    expect(getLbRes.status).toBe(200);
    const getLb = await getLbRes.json();
    expect(getLb.entries).toHaveLength(2);
    expect(getLb.entries[0].rank).toBe(1);
    expect(getLb.entries[0].handle).toBe('WhaleKing');

    // Re-submitting same gameId upserts rather than duplicating
    await gamePatch(
      makeJsonRequest(`http://localhost/api/game/${g1.id}`, 'PATCH', {
        action: 'tick',
      }),
      { params: Promise.resolve({ id: g1.id }) }
    );
    await leaderboardPost(
      makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
        gameId: g1.id,
        handle: 'LegitFounder',
      })
    );
    const afterUpsert = await (
      await leaderboardGet(new Request('http://localhost/api/leaderboard'))
    ).json();
    expect(afterUpsert.entries).toHaveLength(2);
    expect(
      afterUpsert.entries.some((e: { handle: string }) => e.handle === 'LegitFounder')
    ).toBe(true);
  });

  it('Per-gameId lock serializes concurrent email action and tick mutations safely', async () => {
    const createRes = await gameCreatePost(
      makeJsonRequest('http://localhost/api/game', 'POST', {
        businessType: 'software',
        businessName: 'LockTestCo',
      })
    );
    const created = await createRes.json();
    const gameId = created.game.id as string;
    const email = created.emails[0];
    const positiveOption = email.actionOptions.find(
      (o: { cashDelta: number }) => o.cashDelta > 0
    );

    const [r1, r2] = await Promise.all([
      emailActPost(
        makeJsonRequest(`http://localhost/api/emails/${email.id}/act`, 'POST', {
          gameId,
          actionId: positiveOption.id,
        }),
        { params: Promise.resolve({ id: email.id }) }
      ),
      emailActPost(
        makeJsonRequest(`http://localhost/api/emails/${email.id}/act`, 'POST', {
          gameId,
          actionId: positiveOption.id,
        }),
        { params: Promise.resolve({ id: email.id }) }
      ),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const loaded = await (
      await gameGet(new Request(`http://localhost/api/game/${gameId}`), {
        params: Promise.resolve({ id: gameId }),
      })
    ).json();
    expect(loaded.game.cash).toBe(1000 + positiveOption.cashDelta);
  });
});
