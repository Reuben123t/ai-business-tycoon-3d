import net from 'node:net';
import crypto from 'node:crypto';
import { getBusinessDefinition } from '../sim/catalog';
import { sanitizeTextField } from '../sim/economy';
import { sanitizeEmailsForAutomation } from '../sim/emails';
import {
  INSTRUMENT_IDS,
  UPGRADE_TRACKS,
  type AiProviderId,
  type AutomationEmailDecision,
  type AutomationPolicy,
  type AutomationWorkAction,
  type BusinessTypeId,
  type EmailActionOption,
  type EmailCategory,
  type EmailRecord,
  type InstrumentId,
  type UpgradeTrack,
} from '../sim/types';

export const AI_TIMEOUT_MS = 12_000;

export const DEFAULT_AI_MODELS: Record<AiProviderId, string> = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.5-flash',
  anthropic: 'claude-3-5-haiku-latest',
  'openai-compatible': 'gpt-4o-mini',
};

export interface AiRequestConfig {
  provider?: string;
  apiKey?: string | null;
  headerApiKey?: string | null;
  baseUrl?: string | null;
  model?: string | null;
}

export type ResolvedAiConfig =
  | {
      ok: true;
      provider: AiProviderId;
      apiKey: string;
      model: string;
      baseUrl?: string;
    }
  | {
      ok: false;
      status: number;
      error: 'NO_API_KEY' | 'INVALID_PROVIDER_CONFIG';
      message: string;
      fallbackAvailable?: boolean;
    };

export type AiCallFailure = {
  ok: false;
  status: number;
  error: 'NO_API_KEY' | 'INVALID_API_KEY' | 'PROVIDER_ERROR' | 'INVALID_PROVIDER_CONFIG';
  message: string;
  fallbackAvailable?: boolean;
};

function isValidProviderId(value: unknown): value is AiProviderId {
  return (
    value === 'openai' ||
    value === 'gemini' ||
    value === 'anthropic' ||
    value === 'openai-compatible'
  );
}

function isPrivateOrBlockedIpv4(ip: string, allowLocalhostInDev: boolean): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) {
    return !(allowLocalhostInDev && ip === '127.0.0.1');
  }
  if (a === 169 && b === 254) return true; // 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10
  return false;
}

function isBlockedIpv6(rawHost: string): boolean {
  const host = rawHost.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host.includes(':')) return false;
  const normalized = host.split('%')[0];
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // fc00::/7
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true; // fe80::/10
  }
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrBlockedIpv4(mapped, false);
    }
    return true;
  }
  return false;
}

export function validateOpenAiCompatibleBaseUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; message: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, message: 'Invalid custom OpenAI-compatible base URL.' };
  }

  const isProd = process.env.NODE_ENV === 'production';
  const hostname = parsed.hostname.toLowerCase();
  const bareHost = hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '');

  if (parsed.protocol === 'http:') {
    const isLoopbackHttp =
      !isProd && (bareHost === 'localhost' || bareHost === '127.0.0.1');
    if (!isLoopbackHttp) {
      return {
        ok: false,
        message: 'Custom OpenAI-compatible baseUrl must use https://.',
      };
    }
  } else if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      message: 'Custom OpenAI-compatible baseUrl must use https://.',
    };
  }

  if (
    bareHost === '0.0.0.0' ||
    bareHost === 'localhost.localdomain' ||
    bareHost.endsWith('.localdomain') ||
    bareHost.endsWith('.local') ||
    bareHost.endsWith('.internal') ||
    (isProd && bareHost === 'localhost')
  ) {
    return {
      ok: false,
      message: 'Blocked private or internal hostname in custom baseUrl.',
    };
  }

  if (net.isIPv4(bareHost)) {
    if (isPrivateOrBlockedIpv4(bareHost, !isProd)) {
      return {
        ok: false,
        message: 'Blocked private or loopback IPv4 address in custom baseUrl.',
      };
    }
  } else if (net.isIPv6(bareHost) || bareHost.includes(':')) {
    if (isBlockedIpv6(bareHost)) {
      return {
        ok: false,
        message: 'Blocked loopback or private IPv6 address in custom baseUrl.',
      };
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

function getServerKeyForProvider(
  provider: AiProviderId,
  hasClientBaseUrl = false
): string | null {
  if (provider === 'openai') {
    return process.env.OPENAI_API_KEY?.trim() || null;
  }
  if (provider === 'openai-compatible') {
    if (
      hasClientBaseUrl ||
      process.env.AI_PROVIDER?.trim() !== 'openai-compatible' ||
      !process.env.AI_BASE_URL?.trim()
    ) {
      return null;
    }
    return process.env.OPENAI_API_KEY?.trim() || null;
  }
  if (provider === 'gemini') {
    return process.env.GEMINI_API_KEY?.trim() || null;
  }
  if (provider === 'anthropic') {
    return process.env.ANTHROPIC_API_KEY?.trim() || null;
  }
  return null;
}

function inferProviderFromEnv(): AiProviderId {
  const configured = process.env.AI_PROVIDER?.trim();
  if (isValidProviderId(configured)) return configured;
  if (process.env.OPENAI_API_KEY?.trim()) return 'openai';
  if (process.env.GEMINI_API_KEY?.trim()) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY?.trim()) return 'anthropic';
  return 'openai';
}

export function resolveAiConfig(input: AiRequestConfig): ResolvedAiConfig {
  const provider: AiProviderId = isValidProviderId(input.provider)
    ? input.provider
    : inferProviderFromEnv();

  const hasClientBaseUrl = Boolean(
    typeof input.baseUrl === 'string' && input.baseUrl.trim()
  );

  const playerKey =
    (typeof input.apiKey === 'string' && input.apiKey.trim()) ||
    (typeof input.headerApiKey === 'string' && input.headerApiKey.trim()) ||
    null;

  const envKey = getServerKeyForProvider(provider, hasClientBaseUrl);
  const apiKey = playerKey || envKey;

  if (!apiKey) {
    return {
      ok: false,
      status: 400,
      error: 'NO_API_KEY',
      message:
        'No AI API key configured. Enter your own key or use built-in simulation fallback.',
      fallbackAvailable: true,
    };
  }

  const model =
    input.model?.trim() ||
    process.env.AI_MODEL?.trim() ||
    DEFAULT_AI_MODELS[provider];

  if (provider === 'openai-compatible') {
    const rawBaseUrl = input.baseUrl?.trim() || process.env.AI_BASE_URL?.trim() || '';
    if (!rawBaseUrl) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_PROVIDER_CONFIG',
        message: 'A valid https:// baseUrl is required for openai-compatible provider.',
      };
    }
    const validated = validateOpenAiCompatibleBaseUrl(rawBaseUrl);
    if (!validated.ok) {
      return {
        ok: false,
        status: 400,
        error: 'INVALID_PROVIDER_CONFIG',
        message: validated.message,
      };
    }
    return {
      ok: true,
      provider,
      apiKey,
      model,
      baseUrl: validated.url,
    };
  }

  return {
    ok: true,
    provider,
    apiKey,
    model,
  };
}

function sanitizeErrorSnippet(text: string): string {
  return text
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]')
    .replace(/(sk-[a-zA-Z0-9_-]{8,})/g, '[REDACTED]')
    .replace(/(AIza[a-zA-Z0-9_-]{8,})/g, '[REDACTED]')
    .slice(0, 240);
}

async function callProviderJsonPrompt(
  config: Extract<ResolvedAiConfig, { ok: true }>,
  systemPrompt: string,
  userPrompt: string
): Promise<
  | { ok: true; text: string }
  | AiCallFailure
> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    let response: Response;

    if (config.provider === 'openai' || config.provider === 'openai-compatible') {
      const endpoint =
        config.provider === 'openai-compatible' && config.baseUrl
          ? config.baseUrl.endsWith('/chat/completions')
            ? config.baseUrl
            : `${config.baseUrl}/chat/completions`
          : 'https://api.openai.com/v1/chat/completions';

      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          temperature: 0.4,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return mapUpstreamFailure(config.provider, response.status, await safeReadText(response));
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      return { ok: true, text };
    }

    if (config.provider === 'gemini') {
      const safeModel = encodeURIComponent(config.model);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

      response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return mapUpstreamFailure('gemini', response.status, await safeReadText(response));
      }

      const data = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      return { ok: true, text };
    }

    // anthropic
    response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 900,
        temperature: 0.4,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return mapUpstreamFailure('anthropic', response.status, await safeReadText(response));
    }

    const data = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const text = data.content?.find((c) => c.type === 'text')?.text ?? '';
    return { ok: true, text };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 502,
      error: 'PROVIDER_ERROR',
      message: isTimeout
        ? 'AI provider request timed out after 12 seconds.'
        : 'Unable to reach AI provider.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function safeReadText(response: Response): Promise<string> {
  try {
    return await response.text();
  } catch {
    return '';
  }
}

function mapUpstreamFailure(
  provider: AiProviderId,
  status: number,
  bodyText: string
): AiCallFailure {
  const upperBody = bodyText.toUpperCase();
  const isGeminiInvalidKey =
    provider === 'gemini' &&
    status === 400 &&
    (upperBody.includes('API_KEY_INVALID') ||
      upperBody.includes('PERMISSION_DENIED') ||
      upperBody.includes('API KEY NOT VALID'));

  if (status === 401 || status === 403 || isGeminiInvalidKey) {
    return {
      ok: false,
      status: 401,
      error: 'INVALID_API_KEY',
      message:
        'AI provider rejected the API key. Check your key and provider selection.',
    };
  }

  if (status === 429) {
    return {
      ok: false,
      status: 429,
      error: 'PROVIDER_ERROR',
      message: 'AI provider rate limit exceeded. Please try again shortly.',
    };
  }

  const sanitized = sanitizeErrorSnippet(bodyText);
  return {
    ok: false,
    status: 502,
    error: 'PROVIDER_ERROR',
    message: sanitized
      ? `AI provider returned status ${status}: ${sanitized}`
      : `AI provider returned status ${status}.`,
  };
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const stripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(stripped);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = stripped.indexOf('{');
    const lastBrace = stripped.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        const parsed = JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

const VALID_CATEGORIES: EmailCategory[] = [
  'opportunity',
  'client',
  'crisis',
  'market',
  'operations',
];

export async function generateEmailWithAi(params: {
  config: Extract<ResolvedAiConfig, { ok: true }>;
  gameId?: string;
  businessType: BusinessTypeId;
  businessName: string;
  businessLevel: number;
  cash: number;
  reputation: number;
  promptContext?: string;
}): Promise<{ ok: true; email: EmailRecord } | AiCallFailure> {
  const def = getBusinessDefinition(params.businessType);
  const systemPrompt = `You generate realistic in-game business emails for a business simulator game.
Return ONLY valid JSON matching this schema:
{
  "sender": "name@company.example",
  "subject": "Short email subject",
  "body": "2-3 sentence business scenario",
  "category": "opportunity|client|crisis|market|operations",
  "actionOptions": [
    {
      "id": "snake_case_id_1",
      "label": "Short action button label",
      "cashDelta": 250,
      "reputationDelta": 4,
      "summary": "Outcome sentence",
      "requiresFunds": false
    },
    {
      "id": "snake_case_id_2",
      "label": "Short action button label",
      "cashDelta": -120,
      "reputationDelta": 9,
      "summary": "Outcome sentence",
      "requiresFunds": true
    }
  ]
}`;

  const userPrompt = `Business: ${params.businessName} (${def.name})
Level: ${params.businessLevel}, Cash: $${params.cash}, Reputation: ${params.reputation}/100
${params.promptContext ? `Focus: ${params.promptContext}` : 'Create a timely business event with 2 balanced choices.'}`;

  const callRes = await callProviderJsonPrompt(params.config, systemPrompt, userPrompt);
  if (!callRes.ok) return callRes;

  const parsed = extractJsonObject(callRes.text);
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      error: 'PROVIDER_ERROR',
      message: 'AI provider returned malformed JSON for email generation.',
    };
  }

  const rawOptions = Array.isArray(parsed.actionOptions) ? parsed.actionOptions : [];
  const normalizedOptions: EmailActionOption[] = rawOptions
    .slice(0, 3)
    .map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const cashDelta = Number(obj.cashDelta);
      const repDelta = Number(obj.reputationDelta);
      const clampedCash = Number.isFinite(cashDelta)
        ? Math.max(-2500, Math.min(5000, Math.round(cashDelta)))
        : idx === 0
          ? 200
          : -100;
      const clampedRep = Number.isFinite(repDelta)
        ? Math.max(-20, Math.min(20, Math.round(repDelta)))
        : 4;
      return {
        id: sanitizeTextField(obj.id, `ai_option_${idx + 1}`, 40).replace(/\s+/g, '_'),
        label: sanitizeTextField(obj.label, `Choose Option ${idx + 1}`, 60),
        cashDelta: clampedCash,
        reputationDelta: clampedRep,
        summary: sanitizeTextField(obj.summary, 'Executed strategic decision.', 180),
        requiresFunds: clampedCash < 0 ? Boolean(obj.requiresFunds ?? true) : false,
      };
    });

  if (normalizedOptions.length === 0) {
    normalizedOptions.push(
      {
        id: 'accept_proposal',
        label: 'Accept Commercial Offer (+$220)',
        cashDelta: 220,
        reputationDelta: 4,
        summary: 'Accepted the partner proposal.',
        requiresFunds: false,
      },
      {
        id: 'invest_quality',
        label: 'Invest in Premium Delivery (-$110, +8 Rep)',
        cashDelta: -110,
        reputationDelta: 8,
        summary: 'Delivered premium results and boosted reputation.',
        requiresFunds: true,
      }
    );
  }

  const rawCat = String(parsed.category ?? 'opportunity');
  const category: EmailCategory = VALID_CATEGORIES.includes(rawCat as EmailCategory)
    ? (rawCat as EmailCategory)
    : 'opportunity';

  const slug =
    params.businessName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'venture';

  const email: EmailRecord = {
    id: crypto.randomUUID(),
    gameId: params.gameId ?? 'stateless',
    sender: sanitizeTextField(parsed.sender, 'briefings@partner-network.example', 100),
    recipient: `founder@${slug}.tycoon.local`,
    subject: sanitizeTextField(parsed.subject, `${def.name} Strategic Update`, 120),
    body: sanitizeTextField(
      parsed.body,
      `New opportunity arrived for ${params.businessName}.`,
      1200
    ),
    direction: 'inbound',
    category,
    status: 'unread',
    actionOptions: normalizedOptions,
    chosenAction: null,
    aiGenerated: true,
    createdAt: new Date().toISOString(),
    actedAt: null,
  };

  return { ok: true, email };
}

export async function automateWithAi(params: {
  config: Extract<ResolvedAiConfig, { ok: true }>;
  businessType: BusinessTypeId;
  businessName: string;
  cash: number;
  reputation: number;
  unreadEmails: EmailRecord[];
  policy: AutomationPolicy;
}): Promise<
  | {
      ok: true;
      decisions: AutomationEmailDecision[];
      workAction: AutomationWorkAction;
    }
  | AiCallFailure
> {
  const safeEmails = sanitizeEmailsForAutomation(params.unreadEmails);
  const emailSummary = safeEmails.map((e) => ({
    emailId: e.id,
    subject: e.subject,
    category: e.category,
    actionOptions: e.actionOptions.map((o) => ({
      id: o.id,
      label: o.label,
      cashDelta: o.cashDelta,
      reputationDelta: o.reputationDelta,
      requiresFunds: Boolean(o.requiresFunds),
    })),
  }));

  const systemPrompt = `You are an autonomous business executive AI managing inbox triage and operations.
Return ONLY valid JSON:
{
  "decisions": [
    {
      "emailId": "uuid",
      "actionId": "valid_action_id_from_email",
      "reason": "short reason"
    }
  ],
  "workAction": {
    "type": "tick|upgrade|invest|none",
    "track": "talent|infrastructure|marketing|automation (only if type=upgrade)",
    "instrumentId": "index_etf|ai_tech_stock|treasury_bond|venture_fund|reit_campus (only if type=invest)",
    "shares": 1,
    "reason": "short reason"
  }
}`;

  const userPrompt = `Business: ${params.businessName} (${params.businessType})
Cash: $${params.cash}, Reputation: ${params.reputation}/100, Policy: ${params.policy}
Unread emails: ${JSON.stringify(emailSummary)}`;

  const callRes = await callProviderJsonPrompt(params.config, systemPrompt, userPrompt);
  if (!callRes.ok) return callRes;

  const parsed = extractJsonObject(callRes.text);
  if (!parsed) {
    return {
      ok: false,
      status: 502,
      error: 'PROVIDER_ERROR',
      message: 'AI provider returned malformed JSON for automation.',
    };
  }

  const emailMap = new Map(safeEmails.map((e) => [e.id, e]));
  const rawDecisions = Array.isArray(parsed.decisions) ? parsed.decisions : [];
  const decisions: AutomationEmailDecision[] = [];

  for (const item of rawDecisions) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const emailId = String(obj.emailId ?? '');
    const email = emailMap.get(emailId);
    if (!email) continue;

    const requestedAction = String(obj.actionId ?? '');
    const validOption =
      email.actionOptions.find((o) => o.id === requestedAction) ??
      email.actionOptions[0];
    if (!validOption) continue;

    decisions.push({
      emailId: email.id,
      actionId: validOption.id,
      reason: sanitizeTextField(obj.reason, 'AI executive decision', 160),
    });
  }

  const rawWork =
    parsed.workAction && typeof parsed.workAction === 'object'
      ? (parsed.workAction as Record<string, unknown>)
      : {};
  const rawType = String(rawWork.type ?? 'tick');
  const workType: AutomationWorkAction['type'] =
    rawType === 'upgrade' || rawType === 'invest' || rawType === 'none'
      ? rawType
      : 'tick';

  const track = (UPGRADE_TRACKS as readonly string[]).includes(String(rawWork.track))
    ? (String(rawWork.track) as UpgradeTrack)
    : undefined;
  const instrumentId = (INSTRUMENT_IDS as readonly string[]).includes(
    String(rawWork.instrumentId)
  )
    ? (String(rawWork.instrumentId) as InstrumentId)
    : undefined;
  const sharesNum = Number(rawWork.shares);
  const shares =
    Number.isSafeInteger(sharesNum) && sharesNum >= 1 ? sharesNum : 1;

  const workAction: AutomationWorkAction = {
    type: workType,
    track,
    instrumentId,
    shares,
    reason: sanitizeTextField(rawWork.reason, 'AI automation work step', 160),
  };

  return { ok: true, decisions, workAction };
}
