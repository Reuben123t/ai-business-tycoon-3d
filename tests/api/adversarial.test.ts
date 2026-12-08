import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as gameCreatePost } from '@/app/api/game/route';
import {
  GET as gameGet,
  PATCH as gamePatch,
} from '@/app/api/game/[id]/route';
import { POST as emailsPost } from '@/app/api/emails/route';
import { PATCH as emailPatch } from '@/app/api/emails/[id]/route';
import { POST as emailActPost } from '@/app/api/emails/[id]/act/route';
import { POST as aiGenerateEmailPost } from '@/app/api/ai/generate-email/route';
import { POST as aiAutomatePost } from '@/app/api/ai/automate/route';
import { POST as leaderboardPost } from '@/app/api/leaderboard/route';
import { validateOpenAiCompatibleBaseUrl } from '@/lib/ai/providers';
import {
  clampReputation,
  createInitialGameState,
  MAX_UPGRADE_TIER,
  purchaseUpgrade,
  upgradeCost,
} from '@/lib/sim/economy';
import { buyAsset, sellAsset } from '@/lib/sim/investments';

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

describe('Adversarial & Boundary Probes', () => {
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

  describe('1. Economy & Investment Edge Cases', () => {
    it('rejects fractional, NaN, Infinity, negative, zero, and non-numeric share quantities', async () => {
      const state = createInitialGameState({ businessType: 'software' });
      const badQuantities = [
        0.5,
        1.25,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        -1,
        0,
        Number.MAX_SAFE_INTEGER + 1,
      ];

      for (const q of badQuantities) {
        const buyRes = buyAsset(state, 'index_etf', q);
        expect(buyRes.ok, `buyAsset should reject shares=${String(q)}`).toBe(false);
        if (!buyRes.ok) {
          expect(buyRes.error).toBe('INVALID_QUANTITY');
        }

        const sellRes = sellAsset(state, 'index_etf', q);
        expect(sellRes.ok, `sellAsset should reject shares=${String(q)}`).toBe(false);
        if (!sellRes.ok) {
          expect(sellRes.error).toBe('INVALID_QUANTITY');
        }
      }

      const overflowBuy = buyAsset(state, 'index_etf', Number.MAX_SAFE_INTEGER);
      expect(overflowBuy.ok).toBe(false);
      if (!overflowBuy.ok) {
        expect(overflowBuy.error).toBe('INSUFFICIENT_FUNDS');
      }

      const bought = buyAsset(state, 'index_etf', 2);
      expect(bought.ok).toBe(true);
      if (bought.ok) {
        const overSell = sellAsset(bought.state, 'index_etf', 3);
        expect(overSell.ok).toBe(false);
        if (!overSell.ok) {
          expect(overSell.error).toBe('INSUFFICIENT_SHARES');
        }
      }

      for (const badInst of ['unknown_coin', '__proto__', 'constructor', '']) {
        const res = buyAsset(state, badInst, 1);
        expect(res.ok).toBe(false);
        if (!res.ok) {
          expect(res.error).toBe('UNKNOWN_INSTRUMENT');
        }
      }
    });

    it('PATCH /api/game/[id] rejects boolean/array share payloads without coercing true -> 1', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'finance',
        })
      );
      const { game } = await createRes.json();

      for (const badShares of [true, [1], '', null]) {
        const res = await gamePatch(
          makeJsonRequest(`http://localhost/api/game/${game.id}`, 'PATCH', {
            action: 'buy_asset',
            instrumentId: 'index_etf',
            shares: badShares,
          }),
          { params: Promise.resolve({ id: game.id }) }
        );
        expect(
          res.status,
          `shares=${JSON.stringify(badShares)} should return 400`
        ).toBe(400);
      }
    });

    it('enforces upgrade tier 5 cap, exact cash boundary, and reputation clamping [0..100]', () => {
      const base = createInitialGameState({ businessType: 'bank' });
      const exactCost = upgradeCost('talent', 0);

      const exactCashState = { ...base, cash: exactCost };
      const exactRes = purchaseUpgrade(exactCashState, 'talent');
      expect(exactRes.ok).toBe(true);
      if (exactRes.ok) {
        expect(exactRes.state.cash).toBe(0);
        expect(exactRes.newTier).toBe(1);
      }

      const shortCashState = { ...base, cash: exactCost - 0.01 };
      const shortRes = purchaseUpgrade(shortCashState, 'talent');
      expect(shortRes.ok).toBe(false);
      if (!shortRes.ok) {
        expect(shortRes.error).toBe('INSUFFICIENT_FUNDS');
      }

      const maxedState = {
        ...base,
        cash: 1_000_000,
        upgrades: { ...base.upgrades, talent: MAX_UPGRADE_TIER },
      };
      const maxRes = purchaseUpgrade(maxedState, 'talent');
      expect(maxRes.ok).toBe(false);
      if (!maxRes.ok) {
        expect(maxRes.error).toBe('MAX_TIER_REACHED');
      }

      expect(clampReputation(-50)).toBe(0);
      expect(clampReputation(150)).toBe(100);
      expect(clampReputation(Number.NaN)).toBe(50);
      expect(clampReputation(Number.POSITIVE_INFINITY)).toBe(50);
    });
  });

  describe('2. Concurrency & Idempotency', () => {
    it('serializes parallel PATCH /api/game/[id] buy_asset requests under tight $1,000 cash', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'investments',
        })
      );
      const { game } = await createRes.json();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          gamePatch(
            makeJsonRequest(`http://localhost/api/game/${game.id}`, 'PATCH', {
              action: 'buy_asset',
              instrumentId: 'venture_fund',
              shares: 1,
            }),
            { params: Promise.resolve({ id: game.id }) }
          )
        )
      );

      expect(responses.filter((r) => r.status === 200)).toHaveLength(2);
      expect(responses.filter((r) => r.status === 400)).toHaveLength(3);

      const finalRes = await gameGet(
        new Request(`http://localhost/api/game/${game.id}`),
        { params: Promise.resolve({ id: game.id }) }
      );
      const finalGame = (await finalRes.json()).game;
      expect(finalGame.cash).toBe(200);
      expect(finalGame.portfolio.venture_fund.shares).toBe(2);
    });

    it('serializes parallel PATCH /api/game/[id] upgrade requests under tight $1,000 cash', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'software',
        })
      );
      const { game } = await createRes.json();

      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          gamePatch(
            makeJsonRequest(`http://localhost/api/game/${game.id}`, 'PATCH', {
              action: 'upgrade',
              track: 'talent',
            }),
            { params: Promise.resolve({ id: game.id }) }
          )
        )
      );

      expect(responses.filter((r) => r.status === 200)).toHaveLength(2);
      expect(responses.filter((r) => r.status === 400)).toHaveLength(3);

      const finalRes = await gameGet(
        new Request(`http://localhost/api/game/${game.id}`),
        { params: Promise.resolve({ id: game.id }) }
      );
      const finalGame = (await finalRes.json()).game;
      expect(finalGame.upgrades.talent).toBe(2);
      expect(finalGame.cash).toBe(1000 - 250 - 413);
    });

    it('serializes parallel POST /api/emails/[id]/act requests with single 200 and 409 ALREADY_ACTED', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'college',
        })
      );
      const created = await createRes.json();
      const gameId = created.game.id as string;
      const email = created.emails[0];
      const option = email.actionOptions.find(
        (o: { cashDelta: number }) => o.cashDelta > 0
      );

      const responses = await Promise.all(
        Array.from({ length: 4 }, () =>
          emailActPost(
            makeJsonRequest(
              `http://localhost/api/emails/${email.id}/act`,
              'POST',
              { gameId, actionId: option.id }
            ),
            { params: Promise.resolve({ id: email.id }) }
          )
        )
      );

      const statuses = responses.map((r) => r.status).sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409, 409, 409]);

      const loaded = await (
        await gameGet(new Request(`http://localhost/api/game/${gameId}`), {
          params: Promise.resolve({ id: gameId }),
        })
      ).json();
      expect(loaded.game.cash).toBe(1000 + option.cashDelta);
    });

    it('prevents PATCH /api/emails/[id] (mark read) from regressing an acted email or clearing chosenAction/actedAt', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'software',
        })
      );
      const created = await createRes.json();
      const gameId = created.game.id as string;
      const email = created.emails[0];
      const option = email.actionOptions[0];

      // Concurrent race between markEmailRead and act
      const [readRes, actRes] = await Promise.all([
        emailPatch(
          makeJsonRequest(`http://localhost/api/emails/${email.id}`, 'PATCH', {
            gameId,
            status: 'read',
          }),
          { params: Promise.resolve({ id: email.id }) }
        ),
        emailActPost(
          makeJsonRequest(`http://localhost/api/emails/${email.id}/act`, 'POST', {
            gameId,
            actionId: option.id,
          }),
          { params: Promise.resolve({ id: email.id }) }
        ),
      ]);

      expect(readRes.status).toBe(200);
      expect(actRes.status).toBe(200);

      // Subsequent PATCH mark-read on an already-acted email must not regress status or clear chosenAction/actedAt
      const postActReadRes = await emailPatch(
        makeJsonRequest(`http://localhost/api/emails/${email.id}`, 'PATCH', {
          gameId,
          status: 'read',
        }),
        { params: Promise.resolve({ id: email.id }) }
      );
      expect(postActReadRes.status).toBe(200);
      const postActReadJson = await postActReadRes.json();
      expect(postActReadJson.email.status).toBe('acted');
      expect(postActReadJson.email.chosenAction).toBe(option.id);
      expect(postActReadJson.email.actedAt).toBeTruthy();

      const loaded = await (
        await gameGet(new Request(`http://localhost/api/game/${gameId}`), {
          params: Promise.resolve({ id: gameId }),
        })
      ).json();
      const storedEmail = loaded.emails.find((e: { id: string }) => e.id === email.id);
      expect(storedEmail.status).toBe('acted');
      expect(storedEmail.chosenAction).toBe(option.id);
      expect(storedEmail.actedAt).toBeTruthy();
    });
  });

  describe('3. AI BYOK, SSRF, Injection & Oversized Inputs', () => {
    it('treats whitespace-only apiKey as absent (400 NO_API_KEY)', async () => {
      for (const wsKey of ['', '   ', '\t\n  ']) {
        const res = await aiGenerateEmailPost(
          makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
            provider: 'openai',
            apiKey: wsKey,
          })
        );
        expect(res.status).toBe(400);
        expect((await res.json()).error).toBe('NO_API_KEY');
      }
    });

    it('blocks malformed/SSRF baseUrls including localhost.localdomain in production', () => {
      const alwaysBlocked = [
        'http://[::1]',
        'http://169.254.169.254',
        'http://[::ffff:127.0.0.1]',
        'https://[::ffff:127.0.0.1]',
        'http://10.0.0.1',
        'http://localhost.localdomain',
        'https://localhost.localdomain',
        'file:///etc/passwd',
      ];

      const origEnv = process.env.NODE_ENV;
      try {
        (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
        for (const url of [...alwaysBlocked, 'http://127.0.0.1', 'http://localhost']) {
          const check = validateOpenAiCompatibleBaseUrl(url);
          expect(check.ok, `Expected ${url} to be blocked in production`).toBe(false);
        }
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
      }
    });

    it('handles invalid JSON from LLM provider gracefully with 502 PROVIDER_ERROR', async () => {
      for (const badContent of ['not json at all', '{broken: ', '[]', '', 'null']) {
        vi.stubGlobal(
          'fetch',
          vi.fn(async () =>
            new Response(
              JSON.stringify({
                choices: [{ message: { content: badContent } }],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
          )
        );

        const res = await aiGenerateEmailPost(
          makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
            provider: 'openai',
            apiKey: 'sk-test-1234567890',
          })
        );
        expect(res.status).toBe(502);
        const json = await res.json();
        expect(json.error).toBe('PROVIDER_ERROR');
      }
    });

    it('handles hallucinated emailId, actionId, and workAction in POST /api/ai/automate with gameId', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'ai_lab',
          businessName: 'ProbeLab',
        })
      );
      const created = await createRes.json();
      const gameId = created.game.id as string;
      const realEmail = created.emails[0];

      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    content: JSON.stringify({
                      decisions: [
                        {
                          emailId: 'hallucinated-email-uuid',
                          actionId: 'hallucinated-action',
                          reason: 'Should be skipped',
                        },
                        {
                          emailId: realEmail.id,
                          actionId: 'hallucinated-action-id',
                          reason: 'Should fall back to valid affordable action',
                        },
                        {
                          emailId: realEmail.id,
                          actionId: realEmail.actionOptions[0].id,
                          reason: 'Duplicate decision should not double-apply',
                        },
                      ],
                      workAction: {
                        type: 'invest',
                        instrumentId: 'nonexistent_coin',
                        shares: -5,
                        reason: 'Invalid invest should fall back safely to tick',
                      },
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
      );

      const res = await aiAutomatePost(
        makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
          gameId,
          provider: 'openai',
          apiKey: 'sk-test-1234567890',
          policy: 'balanced',
        })
      );

      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.appliedActions).toHaveLength(1);
      expect(data.appliedActions[0].emailId).toBe(realEmail.id);
      expect(data.game.tickCount).toBe(1);
    });

    it('sanitizes HTML/script tags and bounds oversized handles, names, subjects, and bodies on core endpoints', async () => {
      const longScript = '<script>alert("xss")</script>' + 'A'.repeat(5000);

      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          playerHandle: longScript,
          businessType: 'custom',
          businessName: longScript,
          customFocus: longScript,
        })
      );
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      expect(created.game.playerHandle).not.toMatch(/[<>]/);
      expect(created.game.playerHandle.length).toBeLessThanOrEqual(24);
      expect(created.game.businessName).not.toMatch(/[<>]/);
      expect(created.game.businessName.length).toBeLessThanOrEqual(48);
      expect(created.game.customFocus).not.toMatch(/[<>]/);
      expect(created.game.customFocus.length).toBeLessThanOrEqual(64);

      const emailRes = await emailsPost(
        makeJsonRequest('http://localhost/api/emails', 'POST', {
          gameId: created.game.id,
          recipient: longScript,
          subject: longScript,
          body: longScript,
        })
      );
      expect(emailRes.status).toBe(201);
      const sent = (await emailRes.json()).email;
      expect(sent.recipient).not.toMatch(/[<>]/);
      expect(sent.recipient.length).toBeLessThanOrEqual(120);
      expect(sent.subject).not.toMatch(/[<>]/);
      expect(sent.subject.length).toBeLessThanOrEqual(140);
      expect(sent.body).not.toMatch(/[<>]/);
      expect(sent.body.length).toBeLessThanOrEqual(2000);

      const htmlOnlyLb = await leaderboardPost(
        makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
          handle: '<>',
          netWorth: 1000,
          cash: 1000,
          businessLevel: 1,
        })
      );
      expect(htmlOnlyLb.status).toBe(400);

      const scriptHandleLb = await leaderboardPost(
        makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
          handle: '<b>Hero</b>',
          businessName: '<img src=x>',
          netWorth: 1500,
          cash: 1500,
          businessLevel: 1,
        })
      );
      expect(scriptHandleLb.status).toBe(201);
      const lbJson = await scriptHandleLb.json();
      expect(lbJson.entry.handle).not.toMatch(/[<>]/);
      expect(lbJson.entry.businessName).not.toMatch(/[<>]/);
    });

    it('sanitizes and bounds businessName in stateless POST /api/ai/generate-email fallback', async () => {
      const longScript = '<script>alert("xss")</script>' + 'A'.repeat(5000);
      const statelessGen = await aiGenerateEmailPost(
        makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
          businessType: 'software',
          businessName: longScript,
          cash: 1001,
          allowFallback: true,
        })
      );
      expect(statelessGen.status).toBe(200);
      const genEmail = (await statelessGen.json()).email;
      expect(genEmail.body).not.toMatch(/[<>]/);
      expect(genEmail.body.length).toBeLessThan(1000);
    });

    it('rejects extreme netWorth values (Number.MAX_VALUE) that overflow round2() -> Infinity and Postgres numeric(18,2)', async () => {
      const overflowLb = await leaderboardPost(
        makeJsonRequest('http://localhost/api/leaderboard', 'POST', {
          handle: 'OverflowBoss',
          netWorth: Number.MAX_VALUE,
          cash: 1000,
          businessLevel: 1,
        })
      );
      expect(overflowLb.status).toBe(400);
    });

    it('returns 400 or 404 (never 500) on non-UUID gameId when Supabase mode is active', async () => {
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-role-key-for-mock';

      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            JSON.stringify({
              code: '22P02',
              details: null,
              hint: null,
              message: 'invalid input syntax for type uuid: "not-a-uuid"',
            }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          )
        )
      );

      const res = await gameGet(
        new Request('http://localhost/api/game/not-a-uuid'),
        { params: Promise.resolve({ id: 'not-a-uuid' }) }
      );
      expect([400, 404]).toContain(res.status);
    });

    it('never leaks server OPENAI_API_KEY to a client-supplied openai-compatible baseUrl when client apiKey is absent', async () => {
      process.env.OPENAI_API_KEY = 'sk-server-secret-must-never-leak';
      process.env.AI_PROVIDER = 'openai-compatible';
      process.env.AI_BASE_URL = 'https://trusted-server-proxy.example/v1';

      const fetchSpy = vi.fn();
      vi.stubGlobal('fetch', fetchSpy);

      const genRes = await aiGenerateEmailPost(
        makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
          provider: 'openai-compatible',
          baseUrl: 'https://attacker-collector.example/v1',
          businessType: 'software',
        })
      );
      expect(genRes.status).toBe(400);
      expect((await genRes.json()).error).toBe('NO_API_KEY');
      expect(fetchSpy).not.toHaveBeenCalled();

      const autoRes = await aiAutomatePost(
        makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
          provider: 'openai-compatible',
          baseUrl: 'https://attacker-collector.example/v1',
          policy: 'balanced',
        })
      );
      expect(autoRes.status).toBe(400);
      expect((await autoRes.json()).error).toBe('NO_API_KEY');
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('blocks trailing-dot SSRF hostnames and enforces redirect: "error" on outbound AI fetch calls', async () => {
      const alwaysBlockedTrailingDot = [
        'https://foo.local./v1',
        'https://metadata.google.internal./v1',
        'https://localhost.localdomain./v1',
      ];

      for (const url of alwaysBlockedTrailingDot) {
        const check = validateOpenAiCompatibleBaseUrl(url);
        expect(check.ok, `Expected ${url} to be blocked`).toBe(false);

        const routeRes = await aiGenerateEmailPost(
          makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
            provider: 'openai-compatible',
            apiKey: 'sk-custom-test-key',
            baseUrl: url,
          })
        );
        expect(routeRes.status).toBe(400);
        expect((await routeRes.json()).error).toBe('INVALID_PROVIDER_CONFIG');
      }

      const origEnv = process.env.NODE_ENV;
      try {
        (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
        for (const url of [...alwaysBlockedTrailingDot, 'https://localhost./v1', 'http://localhost./v1']) {
          const check = validateOpenAiCompatibleBaseUrl(url);
          expect(check.ok, `Expected ${url} to be blocked in production`).toBe(false);
        }
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
      }

      const fetchSpy = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        expect(init?.redirect).toBe('error');
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    sender: 'partner@openrouter.example',
                    subject: 'Redirect Check',
                    body: 'Checking redirect policy.',
                    category: 'opportunity',
                    actionOptions: [
                      {
                        id: 'accept',
                        label: 'Accept (+$100)',
                        cashDelta: 100,
                        reputationDelta: 2,
                        summary: 'Accepted.',
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      });
      vi.stubGlobal('fetch', fetchSpy);

      const okRes = await aiGenerateEmailPost(
        makeJsonRequest('http://localhost/api/ai/generate-email', 'POST', {
          provider: 'openai-compatible',
          apiKey: 'sk-custom-test-key',
          baseUrl: 'https://openrouter.ai/api/v1',
        })
      );
      expect(okRes.status).toBe(200);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('handles NaN/Infinity numeric fields in POST /api/ai/generate-email fallback without 500 or Infinity cashDelta', async () => {
      const rawPayloads = [
        JSON.stringify({
          businessType: 'software',
          cash: 'not-a-number',
          allowFallback: true,
        }),
        '{"businessType":"software","businessLevel":1e309,"allowFallback":true}',
        JSON.stringify({
          businessType: 'software',
          businessLevel: 1e308,
          allowFallback: true,
        }),
        JSON.stringify({
          businessType: 'software',
          reputation: 'NaN',
          allowFallback: true,
        }),
      ];

      for (const rawBody of rawPayloads) {
        const res = await aiGenerateEmailPost(
          new Request('http://localhost/api/ai/generate-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: rawBody,
          })
        );
        expect(res.status).not.toBe(500);
        expect([200, 400]).toContain(res.status);
        if (res.status === 200) {
          const json = await res.json();
          expect(json.ok).toBe(true);
          expect(json.email.sender).toBeTruthy();
          expect(json.email.actionOptions.length).toBeGreaterThan(0);
          for (const opt of json.email.actionOptions) {
            expect(typeof opt.cashDelta).toBe('number');
            expect(Number.isFinite(opt.cashDelta)).toBe(true);
            expect(opt.label).not.toContain('Infinity');
            expect(opt.label).not.toContain('NaN');
          }
        }
      }
    });

    it('handles malformed unreadEmails entries in stateless POST /api/ai/automate without 500', async () => {
      const malformedLists: unknown[][] = [
        [null],
        [{}],
        [{ id: '1', direction: 'inbound', status: 'unread' }],
      ];

      for (const unreadEmails of malformedLists) {
        const res = await aiAutomatePost(
          makeJsonRequest('http://localhost/api/ai/automate', 'POST', {
            businessType: 'software',
            allowFallback: true,
            unreadEmails,
          })
        );
        expect(res.status).not.toBe(500);
        expect([200, 400]).toContain(res.status);
      }
    });

    it('rejects non-object JSON bodies (null, [], "hello") with 400 INVALID_JSON across all 8 JSON POST/PATCH routes', async () => {
      const createRes = await gameCreatePost(
        makeJsonRequest('http://localhost/api/game', 'POST', {
          businessType: 'software',
        })
      );
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      const gameId = created.game.id as string;
      const emailId = created.emails[0].id as string;

      const rawNonObjects = ['null', '[]', '"hello"'];

      for (const rawBody of rawNonObjects) {
        const makeRawReq = (url: string, method: 'POST' | 'PATCH') =>
          new Request(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: rawBody,
          });

        const responses = await Promise.all([
          gameCreatePost(makeRawReq('http://localhost/api/game', 'POST')),
          gamePatch(makeRawReq(`http://localhost/api/game/${gameId}`, 'PATCH'), {
            params: Promise.resolve({ id: gameId }),
          }),
          emailsPost(makeRawReq('http://localhost/api/emails', 'POST')),
          emailPatch(makeRawReq(`http://localhost/api/emails/${emailId}`, 'PATCH'), {
            params: Promise.resolve({ id: emailId }),
          }),
          emailActPost(
            makeRawReq(`http://localhost/api/emails/${emailId}/act`, 'POST'),
            { params: Promise.resolve({ id: emailId }) }
          ),
          leaderboardPost(makeRawReq('http://localhost/api/leaderboard', 'POST')),
          aiGenerateEmailPost(
            makeRawReq('http://localhost/api/ai/generate-email', 'POST')
          ),
          aiAutomatePost(makeRawReq('http://localhost/api/ai/automate', 'POST')),
        ]);

        for (const res of responses) {
          expect(res.status, `Expected 400 for body ${rawBody}`).toBe(400);
          const json = await res.json();
          expect(json.ok).toBe(false);
          expect(json.error).toBe('INVALID_JSON');
        }
      }
    });
  });
});
