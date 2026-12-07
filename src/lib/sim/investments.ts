import {
  INSTRUMENT_IDS,
  type GameState,
  type InstrumentDefinition,
  type InstrumentId,
  type MarketPrices,
  type PortfolioState,
} from './types';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export const INSTRUMENTS: Record<InstrumentId, InstrumentDefinition> = {
  index_etf: {
    id: 'index_etf',
    name: 'Global Index ETF',
    ticker: 'GIDX',
    initialPrice: 100,
    expectedReturn: 0.011,
    volatility: 0.025,
    dividendYield: 0,
    riskLabel: 'Low',
    description: 'Broad market equity basket with steady compounding and ±2.5% tick swing.',
  },
  ai_tech_stock: {
    id: 'ai_tech_stock',
    name: 'Frontier AI & Tech',
    ticker: 'FAIT',
    initialPrice: 250,
    expectedReturn: 0.018,
    volatility: 0.07,
    dividendYield: 0,
    riskLabel: 'High',
    description: 'High-beta compute and software leaders with ±7% tick volatility.',
  },
  treasury_bond: {
    id: 'treasury_bond',
    name: 'Sovereign Treasury Bond',
    ticker: 'STBY',
    initialPrice: 100,
    expectedReturn: 0.002,
    volatility: 0.005,
    dividendYield: 0.006,
    riskLabel: 'Low',
    description: 'Ultra-stable fixed income paying +0.6% yield per tick with ±0.5% price drift.',
  },
  venture_fund: {
    id: 'venture_fund',
    name: 'Seed Venture Syndicate',
    ticker: 'SEED',
    initialPrice: 400,
    expectedReturn: 0.022,
    volatility: 0.09,
    dividendYield: 0,
    riskLabel: 'High',
    description: 'Asymmetric early-stage startup basket with ±9% tick volatility.',
  },
  reit_campus: {
    id: 'reit_campus',
    name: 'Commercial & Campus REIT',
    ticker: 'REIT',
    initialPrice: 150,
    expectedReturn: 0.005,
    volatility: 0.03,
    dividendYield: 0.009,
    riskLabel: 'Moderate',
    description: 'Real estate trust paying +0.9% dividend per tick with ±3% price swing.',
  },
};

export function isValidInstrumentId(value: unknown): value is InstrumentId {
  return (
    typeof value === 'string' &&
    (INSTRUMENT_IDS as readonly string[]).includes(value)
  );
}

export function listInstruments(): InstrumentDefinition[] {
  return INSTRUMENT_IDS.map((id) => INSTRUMENTS[id]);
}

export function initialMarketPrices(): MarketPrices {
  return {
    index_etf: INSTRUMENTS.index_etf.initialPrice,
    ai_tech_stock: INSTRUMENTS.ai_tech_stock.initialPrice,
    treasury_bond: INSTRUMENTS.treasury_bond.initialPrice,
    venture_fund: INSTRUMENTS.venture_fund.initialPrice,
    reit_campus: INSTRUMENTS.reit_campus.initialPrice,
  };
}

function deterministicUnitWave(instrumentId: InstrumentId, tick: number): number {
  let hash = 2166136261;
  const input = `${instrumentId}:${tick}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const pseudo = ((hash >>> 0) % 10000) / 5000 - 1; // [-1, 1)
  const wave = Math.sin(tick * 0.85 + instrumentId.length * 1.7);
  return Math.max(-1, Math.min(1, 0.55 * wave + 0.45 * pseudo));
}

export function advanceMarketPrices(
  currentPrices: MarketPrices,
  nextTick: number,
  volatilityBias = 1
): MarketPrices {
  const next = { ...currentPrices };
  for (const id of INSTRUMENT_IDS) {
    const def = INSTRUMENTS[id];
    const basePrice =
      typeof currentPrices[id] === 'number' && currentPrices[id] > 0
        ? currentPrices[id]
        : def.initialPrice;
    const wave = deterministicUnitWave(id, nextTick);
    const pctChange =
      def.expectedReturn + wave * def.volatility * Math.max(0.5, volatilityBias);
    const updated = round2(Math.max(10, basePrice * (1 + pctChange)));
    next[id] = updated;
  }
  return next;
}

export function calculatePortfolioValue(
  portfolio: PortfolioState,
  marketPrices: MarketPrices
): number {
  let total = 0;
  for (const id of INSTRUMENT_IDS) {
    const pos = portfolio[id];
    if (!pos || pos.shares <= 0) continue;
    const price = marketPrices[id] ?? INSTRUMENTS[id].initialPrice;
    total += pos.shares * price;
  }
  return round2(total);
}

export function calculatePassiveDividends(
  portfolio: PortfolioState,
  marketPrices: MarketPrices
): number {
  let total = 0;
  for (const id of INSTRUMENT_IDS) {
    const pos = portfolio[id];
    const def = INSTRUMENTS[id];
    if (!pos || pos.shares <= 0 || def.dividendYield <= 0) continue;
    const price = marketPrices[id] ?? def.initialPrice;
    total += pos.shares * price * def.dividendYield;
  }
  return round2(total);
}

export type TradeResult =
  | {
      ok: true;
      state: GameState;
      instrumentId: InstrumentId;
      shares: number;
      unitPrice: number;
      totalAmount: number;
    }
  | {
      ok: false;
      error: 'UNKNOWN_INSTRUMENT' | 'INVALID_QUANTITY' | 'INSUFFICIENT_FUNDS' | 'INSUFFICIENT_SHARES';
      message: string;
    };

export function buyAsset(
  state: GameState,
  instrumentId: string,
  shares: number
): TradeResult {
  if (!isValidInstrumentId(instrumentId)) {
    return {
      ok: false,
      error: 'UNKNOWN_INSTRUMENT',
      message: `Unknown investment instrument: ${instrumentId}`,
    };
  }
  if (!Number.isSafeInteger(shares) || shares < 1) {
    return {
      ok: false,
      error: 'INVALID_QUANTITY',
      message: 'Shares must be a positive whole integer.',
    };
  }

  const unitPrice = state.marketPrices[instrumentId] ?? INSTRUMENTS[instrumentId].initialPrice;
  const totalCost = round2(shares * unitPrice);

  if (state.cash < totalCost) {
    return {
      ok: false,
      error: 'INSUFFICIENT_FUNDS',
      message: `Need $${totalCost.toFixed(2)} to buy ${shares} share(s), but only $${state.cash.toFixed(2)} cash is available.`,
    };
  }

  const existing = state.portfolio[instrumentId];
  const prevShares = existing?.shares ?? 0;
  const prevCost = existing?.avgCost ?? 0;
  const newShares = prevShares + shares;
  const newAvgCost = round2((prevShares * prevCost + totalCost) / newShares);

  const nextPortfolio: PortfolioState = {
    ...state.portfolio,
    [instrumentId]: {
      shares: newShares,
      avgCost: newAvgCost,
    },
  };

  const nextCash = round2(state.cash - totalCost);
  const nextPortfolioValue = calculatePortfolioValue(nextPortfolio, state.marketPrices);
  const nextNetWorth = round2(nextCash + nextPortfolioValue + state.businessAssetValue);

  return {
    ok: true,
    state: {
      ...state,
      cash: nextCash,
      portfolio: nextPortfolio,
      portfolioValue: nextPortfolioValue,
      netWorth: nextNetWorth,
      updatedAt: new Date().toISOString(),
    },
    instrumentId,
    shares,
    unitPrice,
    totalAmount: totalCost,
  };
}

export function sellAsset(
  state: GameState,
  instrumentId: string,
  shares: number
): TradeResult {
  if (!isValidInstrumentId(instrumentId)) {
    return {
      ok: false,
      error: 'UNKNOWN_INSTRUMENT',
      message: `Unknown investment instrument: ${instrumentId}`,
    };
  }
  if (!Number.isSafeInteger(shares) || shares < 1) {
    return {
      ok: false,
      error: 'INVALID_QUANTITY',
      message: 'Shares must be a positive whole integer.',
    };
  }

  const existing = state.portfolio[instrumentId];
  const heldShares = existing?.shares ?? 0;
  if (heldShares < shares) {
    return {
      ok: false,
      error: 'INSUFFICIENT_SHARES',
      message: `Cannot sell ${shares} share(s); only ${heldShares} held.`,
    };
  }

  const unitPrice = state.marketPrices[instrumentId] ?? INSTRUMENTS[instrumentId].initialPrice;
  const proceeds = round2(shares * unitPrice);
  const remainingShares = heldShares - shares;

  const nextPortfolio: PortfolioState = { ...state.portfolio };
  if (remainingShares <= 0) {
    delete nextPortfolio[instrumentId];
  } else {
    nextPortfolio[instrumentId] = {
      shares: remainingShares,
      avgCost: existing?.avgCost ?? unitPrice,
    };
  }

  const nextCash = round2(state.cash + proceeds);
  const nextPortfolioValue = calculatePortfolioValue(nextPortfolio, state.marketPrices);
  const nextNetWorth = round2(nextCash + nextPortfolioValue + state.businessAssetValue);

  return {
    ok: true,
    state: {
      ...state,
      cash: nextCash,
      portfolio: nextPortfolio,
      portfolioValue: nextPortfolioValue,
      netWorth: nextNetWorth,
      updatedAt: new Date().toISOString(),
    },
    instrumentId,
    shares,
    unitPrice,
    totalAmount: proceeds,
  };
}
