import crypto from 'node:crypto';
import { getBusinessDefinition } from './catalog';
import {
  advanceSimulationTick,
  clampReputation,
  enrichGameState,
  purchaseUpgrade,
  sanitizeTextField,
  upgradeCost,
} from './economy';
import { buyAsset, round2 } from './investments';
import {
  UPGRADE_TRACKS,
  type AutomationEmailDecision,
  type AutomationPolicy,
  type AutomationWorkAction,
  type BusinessTypeId,
  type EmailActionOption,
  type EmailCategory,
  type EmailRecord,
  type GameState,
  type InstrumentId,
} from './types';

function makeCompanyEmailAddress(businessName: string): string {
  const slug = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'venture';
  return `founder@${slug}.tycoon.local`;
}

export function createStarterEmailsForGame(game: GameState): EmailRecord[] {
  const def = getBusinessDefinition(game.businessType);
  const recipient = makeCompanyEmailAddress(game.businessName);
  const baseTime = Date.now();

  return def.starterEmails.map((tpl, idx) => ({
    id: crypto.randomUUID(),
    gameId: game.id,
    sender: tpl.sender,
    recipient,
    subject: tpl.subject,
    body: tpl.body,
    direction: 'inbound',
    category: tpl.category,
    status: 'unread',
    actionOptions: tpl.actionOptions,
    chosenAction: null,
    aiGenerated: false,
    createdAt: new Date(baseTime - (def.starterEmails.length - idx) * 1000).toISOString(),
    actedAt: null,
  }));
}

export type EmailActionResult =
  | {
      ok: true;
      email: EmailRecord;
      game: GameState;
      appliedAction: EmailActionOption;
    }
  | {
      ok: false;
      status: number;
      error: 'ALREADY_ACTED' | 'INVALID_ACTION' | 'INSUFFICIENT_FUNDS';
      message: string;
    };

export function applyEmailAction(
  game: GameState,
  email: EmailRecord,
  actionId: string
): EmailActionResult {
  if (email.status === 'acted') {
    return {
      ok: false,
      status: 409,
      error: 'ALREADY_ACTED',
      message: 'This email action has already been executed.',
    };
  }

  const option = email.actionOptions.find((opt) => opt.id === actionId);
  if (!option) {
    return {
      ok: false,
      status: 400,
      error: 'INVALID_ACTION',
      message: `Action "${actionId}" is not valid for this email.`,
    };
  }

  const marketingBoost = 1 + 0.2 * Math.max(0, game.upgrades.marketing);
  const effectiveCashDelta =
    option.cashDelta > 0
      ? round2(option.cashDelta * marketingBoost)
      : round2(option.cashDelta);

  if (
    effectiveCashDelta < 0 &&
    option.requiresFunds === true &&
    game.cash + effectiveCashDelta < 0
  ) {
    return {
      ok: false,
      status: 400,
      error: 'INSUFFICIENT_FUNDS',
      message: `Insufficient cash to take "${option.label}" (requires $${Math.abs(effectiveCashDelta).toFixed(2)}).`,
    };
  }

  const now = new Date().toISOString();
  const nextCash = round2(Math.max(0, game.cash + effectiveCashDelta));
  const nextReputation = clampReputation(game.reputation + option.reputationDelta);

  const nextGame = enrichGameState({
    ...game,
    cash: nextCash,
    reputation: nextReputation,
    updatedAt: now,
  });

  const nextEmail: EmailRecord = {
    ...email,
    status: 'acted',
    chosenAction: option.id,
    actedAt: now,
  };

  return {
    ok: true,
    email: nextEmail,
    game: nextGame,
    appliedAction: {
      ...option,
      cashDelta: effectiveCashDelta,
    },
  };
}

export function createOutboundAndReplyEmails(
  game: GameState,
  input: {
    recipient: string;
    subject: string;
    body: string;
    triggerReply?: boolean;
  }
): { outboundEmail: EmailRecord; replyEmail: EmailRecord | null } {
  const now = Date.now();
  const companyEmail = makeCompanyEmailAddress(game.businessName);
  const recipient = sanitizeTextField(input.recipient, 'partners@market.example', 120);
  const subject = sanitizeTextField(input.subject, 'Partnership Inquiry', 140);
  const body = sanitizeTextField(input.body, 'Following up on next steps.', 2000);

  const outboundEmail: EmailRecord = {
    id: crypto.randomUUID(),
    gameId: game.id,
    sender: companyEmail,
    recipient,
    subject,
    body,
    direction: 'outbound',
    category: 'player',
    status: 'sent',
    actionOptions: [],
    chosenAction: null,
    aiGenerated: false,
    createdAt: new Date(now).toISOString(),
    actedAt: null,
  };

  if (input.triggerReply === false) {
    return { outboundEmail, replyEmail: null };
  }

  const def = getBusinessDefinition(game.businessType);
  const cashOffer = Math.round(140 + game.businessLevel * 45);
  const investCost = Math.round(90 + game.businessLevel * 20);

  const replyEmail: EmailRecord = {
    id: crypto.randomUUID(),
    gameId: game.id,
    sender: recipient,
    recipient: companyEmail,
    subject: subject.toLowerCase().startsWith('re:') ? subject : `Re: ${subject}`,
    body: `Thanks for reaching out from ${game.businessName} (${def.name}). We reviewed your message ("${subject}") and can either finalize a fast commercial deliverable right away or co-fund a deeper strategic partnership.`,
    direction: 'inbound',
    category: 'client',
    status: 'unread',
    actionOptions: [
      {
        id: 'close_fast_deal',
        label: `Finalize Fast Deal (+$${cashOffer})`,
        cashDelta: cashOffer,
        reputationDelta: 4,
        summary: `Closed a rapid response contract with ${recipient}.`,
      },
      {
        id: 'co_fund_initiative',
        label: `Co-Fund Joint Initiative (-$${investCost}, +9 Rep)`,
        cashDelta: -investCost,
        reputationDelta: 9,
        summary: `Deepened long-term partnership credibility with ${recipient}.`,
        requiresFunds: true,
      },
    ],
    chosenAction: null,
    aiGenerated: false,
    createdAt: new Date(now + 100).toISOString(),
    actedAt: null,
  };

  return { outboundEmail, replyEmail };
}

export function sanitizeEmailsForAutomation(raw: unknown): EmailRecord[] {
  if (!Array.isArray(raw)) return [];
  const validDirections = new Set(['inbound', 'outbound']);
  const validStatuses = new Set(['unread', 'read', 'acted', 'sent']);
  const validCategories = new Set([
    'opportunity',
    'client',
    'crisis',
    'market',
    'operations',
    'player',
  ]);

  const sanitized: EmailRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.direction !== 'string' || !validDirections.has(obj.direction)) continue;
    if (typeof obj.status !== 'string' || !validStatuses.has(obj.status)) continue;
    if (!Array.isArray(obj.actionOptions)) continue;

    const cleanOptions: EmailActionOption[] = [];
    for (const rawOpt of obj.actionOptions) {
      if (!rawOpt || typeof rawOpt !== 'object' || Array.isArray(rawOpt)) continue;
      const opt = rawOpt as Record<string, unknown>;
      if (typeof opt.id !== 'string' || !opt.id.trim()) continue;
      if (typeof opt.cashDelta !== 'number' || !Number.isFinite(opt.cashDelta)) continue;
      if (
        typeof opt.reputationDelta !== 'number' ||
        !Number.isFinite(opt.reputationDelta)
      ) {
        continue;
      }
      cleanOptions.push({
        id: opt.id.trim(),
        label:
          typeof opt.label === 'string' && opt.label.trim()
            ? opt.label
            : opt.id.trim(),
        cashDelta: opt.cashDelta,
        reputationDelta: opt.reputationDelta,
        summary: typeof opt.summary === 'string' ? opt.summary : '',
        ...(typeof opt.requiresFunds === 'boolean'
          ? { requiresFunds: opt.requiresFunds }
          : {}),
      });
    }

    const category =
      typeof obj.category === 'string' && validCategories.has(obj.category)
        ? (obj.category as EmailCategory)
        : 'opportunity';

    sanitized.push({
      id: obj.id.trim(),
      gameId: typeof obj.gameId === 'string' ? obj.gameId : 'stateless',
      sender: typeof obj.sender === 'string' ? obj.sender : 'partner@market.example',
      recipient: typeof obj.recipient === 'string' ? obj.recipient : 'founder@venture.tycoon.local',
      subject: typeof obj.subject === 'string' ? obj.subject : 'Business Briefing',
      body: typeof obj.body === 'string' ? obj.body : '',
      direction: obj.direction as EmailRecord['direction'],
      category,
      status: obj.status as EmailRecord['status'],
      actionOptions: cleanOptions,
      chosenAction: typeof obj.chosenAction === 'string' ? obj.chosenAction : null,
      aiGenerated: Boolean(obj.aiGenerated),
      createdAt:
        typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      actedAt: typeof obj.actedAt === 'string' ? obj.actedAt : null,
    });
  }
  return sanitized;
}

export function generateFallbackEmail(input: {
  gameId?: string;
  businessType: BusinessTypeId;
  businessName: string;
  businessLevel: number;
  cash: number;
  reputation: number;
  promptContext?: string;
}): EmailRecord {
  const def = getBusinessDefinition(input.businessType);
  const safeBusinessName = sanitizeTextField(input.businessName, 'Venture Corp', 80);
  const recipient = makeCompanyEmailAddress(safeBusinessName);
  const safeLevel = Number.isFinite(input.businessLevel)
    ? Math.max(1, Math.min(10000, Math.floor(input.businessLevel)))
    : 1;
  const safeCash = Number.isFinite(input.cash)
    ? Math.max(0, Math.min(1e14, input.cash))
    : 1000;
  const safeReputation = Number.isFinite(input.reputation)
    ? Math.max(0, Math.min(100, Math.round(input.reputation)))
    : 50;
  const levelScale = 1 + Math.max(0, safeLevel - 1) * 0.25;
  const contextNote = input.promptContext?.trim()
    ? ` Context focus: ${sanitizeTextField(input.promptContext, '', 120)}.`
    : '';

  const templates: Array<{
    sender: string;
    subject: string;
    body: string;
    category: EmailCategory;
    actionOptions: EmailActionOption[];
  }> = [
    {
      sender: `opportunities@${input.businessType}-network.example`,
      subject: `${def.name} Expansion Contract`,
      body: `A mid-market partner is seeking immediate execution from ${safeBusinessName}.${contextNote} Approve the express deliverable for quick revenue or invest in a flagship rollout.`,
      category: 'opportunity',
      actionOptions: [
        {
          id: 'express_deliverable',
          label: `Deliver Express Scope (+$${Math.round(220 * levelScale)})`,
          cashDelta: Math.round(220 * levelScale),
          reputationDelta: 4,
          summary: 'Completed express client contract profitably.',
        },
        {
          id: 'flagship_rollout',
          label: `Sponsor Flagship Rollout (-$${Math.round(120 * levelScale)}, +10 Rep)`,
          cashDelta: -Math.round(120 * levelScale),
          reputationDelta: 10,
          summary: 'Delivered a showcase deployment that boosted reputation.',
          requiresFunds: true,
        },
      ],
    },
    {
      sender: 'market-desk@tycoon-wire.example',
      subject: 'Sector Demand Surge Briefing',
      body: `Demand for ${def.name} services jumped this cycle.${contextNote} Capture spot consulting fees or subsidize early adopters.`,
      category: 'market',
      actionOptions: [
        {
          id: 'capture_spot_fees',
          label: `Capture Spot Fees (+$${Math.round(185 * levelScale)})`,
          cashDelta: Math.round(185 * levelScale),
          reputationDelta: 3,
          summary: 'Captured peak-demand pricing smoothly.',
        },
        {
          id: 'subsidize_pilots',
          label: `Subsidize Early Adopters (-$${Math.round(95 * levelScale)}, +8 Rep)`,
          cashDelta: -Math.round(95 * levelScale),
          reputationDelta: 8,
          summary: 'Expanded loyal customer pipeline.',
          requiresFunds: true,
        },
      ],
    },
  ];

  const seed = Math.abs(
    Math.floor(safeCash + safeReputation + safeLevel * 7)
  );
  const chosen = templates[seed % templates.length] ?? templates[0];

  return {
    id: crypto.randomUUID(),
    gameId: input.gameId ?? 'stateless',
    sender: chosen.sender,
    recipient,
    subject: chosen.subject,
    body: chosen.body,
    direction: 'inbound',
    category: chosen.category,
    status: 'unread',
    actionOptions: chosen.actionOptions,
    chosenAction: null,
    aiGenerated: false,
    createdAt: new Date().toISOString(),
    actedAt: null,
  };
}

export function runDeterministicAutomation(params: {
  game: GameState;
  unreadEmails: EmailRecord[];
  policy: AutomationPolicy;
}): {
  decisions: AutomationEmailDecision[];
  workAction: AutomationWorkAction;
} {
  const { game, unreadEmails, policy } = params;
  const safeEmails = sanitizeEmailsForAutomation(unreadEmails);
  let simulatedCash = Number.isFinite(game.cash) ? game.cash : 1000;
  const decisions: AutomationEmailDecision[] = [];

  for (const email of safeEmails) {
    if (email.direction !== 'inbound' || email.status === 'acted') continue;
    const affordable = email.actionOptions.filter((opt) => {
      if (opt.cashDelta < 0 && opt.requiresFunds === true) {
        return simulatedCash + opt.cashDelta >= 0;
      }
      return true;
    });
    if (affordable.length === 0) continue;

    let selected = affordable[0];
    if (policy === 'conservative') {
      selected = [...affordable].sort((a, b) => b.cashDelta - a.cashDelta)[0];
    } else if (policy === 'growth') {
      selected = [...affordable].sort(
        (a, b) =>
          b.reputationDelta * 25 + b.cashDelta - (a.reputationDelta * 25 + a.cashDelta)
      )[0];
    } else {
      selected = [...affordable].sort(
        (a, b) =>
          b.cashDelta + b.reputationDelta * 15 - (a.cashDelta + a.reputationDelta * 15)
      )[0];
    }

    const boost = selected.cashDelta > 0 ? 1 + 0.2 * game.upgrades.marketing : 1;
    simulatedCash = round2(Math.max(0, simulatedCash + selected.cashDelta * boost));

    decisions.push({
      emailId: email.id,
      actionId: selected.id,
      reason: `Policy (${policy}) selected "${selected.label}".`,
    });
  }

  let workAction: AutomationWorkAction = {
    type: 'tick',
    reason: `Policy (${policy}) advanced work cycle to collect operating revenue.`,
  };

  if (policy === 'growth') {
    const affordableTracks = UPGRADE_TRACKS.filter(
      (t) =>
        game.upgrades[t] < 5 &&
        simulatedCash >= upgradeCost(t, game.upgrades[t])
    ).sort(
      (a, b) => upgradeCost(a, game.upgrades[a]) - upgradeCost(b, game.upgrades[b])
    );

    if (affordableTracks.length > 0) {
      workAction = {
        type: 'upgrade',
        track: affordableTracks[0],
        reason: `Growth policy prioritized upgrading ${affordableTracks[0]}.`,
      };
    } else if (simulatedCash >= game.marketPrices.index_etf) {
      workAction = {
        type: 'invest',
        instrumentId: 'index_etf',
        shares: 1,
        reason: 'Growth policy deployed spare cash into Global Index ETF.',
      };
    }
  } else if (policy === 'conservative') {
    if (simulatedCash >= game.marketPrices.treasury_bond + 300) {
      workAction = {
        type: 'invest',
        instrumentId: 'treasury_bond',
        shares: 1,
        reason: 'Conservative policy allocated surplus above $300 reserve to Treasury Bonds.',
      };
    }
  } else {
    const trackOrder = ['talent', 'infrastructure', 'marketing', 'automation'] as const;
    const candidate = trackOrder.find(
      (t) =>
        game.upgrades[t] < 5 &&
        simulatedCash - upgradeCost(t, game.upgrades[t]) >= 200
    );
    if (candidate) {
      workAction = {
        type: 'upgrade',
        track: candidate,
        reason: `Balanced policy upgraded ${candidate} while keeping a $200 cash buffer.`,
      };
    }
  }

  return { decisions, workAction };
}

export function executeAutomationWorkAction(
  game: GameState,
  workAction: AutomationWorkAction
): { game: GameState; summary: string } {
  if (workAction.type === 'upgrade' && workAction.track) {
    const res = purchaseUpgrade(game, workAction.track);
    if (res.ok) {
      return {
        game: res.state,
        summary: `Upgraded ${res.track} to tier ${res.newTier} (-$${res.cost.toFixed(2)})`,
      };
    }
  }

  if (workAction.type === 'invest' && workAction.instrumentId) {
    const shares = workAction.shares && workAction.shares >= 1 ? Math.floor(workAction.shares) : 1;
    const res = buyAsset(game, workAction.instrumentId, shares);
    if (res.ok) {
      return {
        game: res.state,
        summary: `Bought ${res.shares} ${res.instrumentId} (-$${res.totalAmount.toFixed(2)})`,
      };
    }
  }

  if (workAction.type === 'none') {
    return { game, summary: 'No additional work action taken' };
  }

  const ticked = advanceSimulationTick(game);
  return {
    game: ticked.state,
    summary: `Ran work cycle #${ticked.summary.tickCount} (+$${ticked.summary.revenueEarned.toFixed(2)} revenue, +$${ticked.summary.dividendsEarned.toFixed(2)} dividends)`,
  };
}

export function sanitizeInstrumentForAutomation(
  raw: unknown
): InstrumentId | undefined {
  if (
    raw === 'index_etf' ||
    raw === 'ai_tech_stock' ||
    raw === 'treasury_bond' ||
    raw === 'venture_fund' ||
    raw === 'reit_campus'
  ) {
    return raw;
  }
  return undefined;
}
