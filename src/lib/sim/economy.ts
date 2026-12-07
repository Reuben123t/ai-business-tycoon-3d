import crypto from 'node:crypto';
import { getBusinessDefinition, isValidBusinessType } from './catalog';
import {
  advanceMarketPrices,
  calculatePassiveDividends,
  calculatePortfolioValue,
  initialMarketPrices,
  round2,
} from './investments';
import {
  UPGRADE_TRACKS,
  type BusinessTypeId,
  type GameState,
  type TickSummary,
  type UpgradeTrack,
  type UpgradesState,
} from './types';

export const STARTING_CASH = 1000;
export const STARTING_REPUTATION = 50;
export const STARTING_BUSINESS_LEVEL = 1;
export const MAX_UPGRADE_TIER = 5;

export const UPGRADE_BASE_COSTS: Record<UpgradeTrack, number> = {
  talent: 250,
  infrastructure: 350,
  marketing: 300,
  automation: 450,
};

export function isValidUpgradeTrack(value: unknown): value is UpgradeTrack {
  return (
    typeof value === 'string' &&
    (UPGRADE_TRACKS as readonly string[]).includes(value)
  );
}

export function clampReputation(value: number): number {
  if (!Number.isFinite(value)) return STARTING_REPUTATION;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function upgradeCost(track: UpgradeTrack, currentTier: number): number {
  const safeTier = Math.max(0, Math.floor(currentTier));
  return Math.round(UPGRADE_BASE_COSTS[track] * Math.pow(1.65, safeTier));
}

export function totalUpgradeSpend(upgrades: UpgradesState): number {
  let total = 0;
  for (const track of UPGRADE_TRACKS) {
    const tier = Math.max(0, Math.min(MAX_UPGRADE_TIER, Math.floor(upgrades[track] ?? 0)));
    for (let t = 0; t < tier; t++) {
      total += upgradeCost(track, t);
    }
  }
  return round2(total);
}

export function computeBusinessLevel(upgrades: UpgradesState): number {
  const totalTiers = UPGRADE_TRACKS.reduce(
    (sum, track) => sum + Math.max(0, Math.floor(upgrades[track] ?? 0)),
    0
  );
  return 1 + Math.floor(totalTiers / 2);
}

export function computeBusinessAssetValue(
  upgrades: UpgradesState,
  businessLevel: number
): number {
  const spend = totalUpgradeSpend(upgrades);
  const levelBonus = Math.max(0, businessLevel - 1) * 400;
  return round2(spend * 0.75 + levelBonus);
}

export function computeNetWorth(
  state: Pick<
    GameState,
    'cash' | 'portfolio' | 'marketPrices' | 'upgrades' | 'businessLevel'
  >
): number {
  const portfolioVal = calculatePortfolioValue(state.portfolio, state.marketPrices);
  const assetVal = computeBusinessAssetValue(state.upgrades, state.businessLevel);
  return round2(state.cash + portfolioVal + assetVal);
}

export function enrichGameState(
  raw: Omit<
    GameState,
    'portfolioValue' | 'businessAssetValue' | 'totalUpgradeSpend' | 'netWorth'
  >
): GameState {
  const businessLevel = computeBusinessLevel(raw.upgrades);
  const spend = totalUpgradeSpend(raw.upgrades);
  const portfolioValue = calculatePortfolioValue(raw.portfolio, raw.marketPrices);
  const businessAssetValue = round2(spend * 0.75 + Math.max(0, businessLevel - 1) * 400);
  const netWorth = round2(raw.cash + portfolioValue + businessAssetValue);

  return {
    ...raw,
    cash: round2(raw.cash),
    reputation: clampReputation(raw.reputation),
    businessLevel,
    portfolioValue,
    businessAssetValue,
    totalUpgradeSpend: spend,
    netWorth,
  };
}

export function sanitizeTextField(
  raw: unknown,
  fallback: string,
  maxLength: number
): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function createInitialGameState(input: {
  id?: string;
  playerHandle?: string;
  businessType: BusinessTypeId;
  businessName?: string;
  customFocus?: string | null;
}): GameState {
  const businessType = isValidBusinessType(input.businessType)
    ? input.businessType
    : 'software';
  const def = getBusinessDefinition(businessType);
  const now = new Date().toISOString();

  const playerHandle = sanitizeTextField(input.playerHandle, 'Founder', 24);
  const businessName = sanitizeTextField(input.businessName, def.name, 48);
  const customFocus =
    businessType === 'custom'
      ? sanitizeTextField(input.customFocus, 'Venture Innovation', 64)
      : input.customFocus
        ? sanitizeTextField(input.customFocus, '', 64) || null
        : null;

  const upgrades: UpgradesState = {
    talent: 0,
    infrastructure: 0,
    marketing: 0,
    automation: 0,
  };

  return enrichGameState({
    id: input.id ?? crypto.randomUUID(),
    playerHandle,
    businessType,
    businessName,
    customFocus,
    cash: STARTING_CASH,
    reputation: STARTING_REPUTATION,
    businessLevel: STARTING_BUSINESS_LEVEL,
    tickCount: 0,
    upgrades,
    portfolio: {},
    marketPrices: initialMarketPrices(),
    automationLog: [],
    createdAt: now,
    updatedAt: now,
  });
}

export type UpgradePurchaseResult =
  | {
      ok: true;
      state: GameState;
      track: UpgradeTrack;
      newTier: number;
      cost: number;
    }
  | {
      ok: false;
      error: 'INVALID_TRACK' | 'MAX_TIER_REACHED' | 'INSUFFICIENT_FUNDS';
      message: string;
    };

export function purchaseUpgrade(
  state: GameState,
  track: string
): UpgradePurchaseResult {
  if (!isValidUpgradeTrack(track)) {
    return {
      ok: false,
      error: 'INVALID_TRACK',
      message: `Unknown upgrade track: ${track}`,
    };
  }

  const currentTier = Math.max(0, Math.floor(state.upgrades[track] ?? 0));
  if (currentTier >= MAX_UPGRADE_TIER) {
    return {
      ok: false,
      error: 'MAX_TIER_REACHED',
      message: `${track} is already at maximum tier (${MAX_UPGRADE_TIER}).`,
    };
  }

  const cost = upgradeCost(track, currentTier);
  if (state.cash < cost) {
    return {
      ok: false,
      error: 'INSUFFICIENT_FUNDS',
      message: `Need $${cost.toFixed(2)} for ${track} tier ${currentTier + 1}, but only $${state.cash.toFixed(2)} cash is available.`,
    };
  }

  const newTier = currentTier + 1;
  const nextUpgrades: UpgradesState = {
    ...state.upgrades,
    [track]: newTier,
  };
  const nextReputation =
    track === 'marketing'
      ? clampReputation(state.reputation + 8)
      : state.reputation;

  const nextState = enrichGameState({
    ...state,
    cash: round2(state.cash - cost),
    reputation: nextReputation,
    upgrades: nextUpgrades,
    updatedAt: new Date().toISOString(),
  });

  return {
    ok: true,
    state: nextState,
    track,
    newTier,
    cost,
  };
}

export function calculateTickRevenue(state: GameState): number {
  const def = getBusinessDefinition(state.businessType);
  const baseMultiplier =
    1 +
    0.35 * Math.max(0, state.upgrades.talent) +
    0.45 * Math.max(0, state.upgrades.infrastructure);
  const automationMultiplier = 1 + 0.25 * Math.max(0, state.upgrades.automation);
  const reputationFactor = 0.75 + clampReputation(state.reputation) / 200;
  return round2(
    def.baseTickIncome * baseMultiplier * automationMultiplier * reputationFactor
  );
}

export function advanceSimulationTick(state: GameState): {
  state: GameState;
  summary: TickSummary;
} {
  const def = getBusinessDefinition(state.businessType);
  const nextTick = state.tickCount + 1;
  const revenueEarned = calculateTickRevenue(state);
  const dividendsEarned = calculatePassiveDividends(
    state.portfolio,
    state.marketPrices
  );
  const nextMarketPrices = advanceMarketPrices(
    state.marketPrices,
    nextTick,
    def.volatilityBias
  );
  const nextCash = round2(state.cash + revenueEarned + dividendsEarned);

  const nextState = enrichGameState({
    ...state,
    tickCount: nextTick,
    cash: nextCash,
    marketPrices: nextMarketPrices,
    updatedAt: new Date().toISOString(),
  });

  return {
    state: nextState,
    summary: {
      tickCount: nextTick,
      revenueEarned,
      dividendsEarned,
      netWorth: nextState.netWorth,
    },
  };
}
