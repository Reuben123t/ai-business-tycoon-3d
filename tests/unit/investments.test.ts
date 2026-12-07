import { describe, expect, it } from 'vitest';
import { advanceSimulationTick, createInitialGameState } from '@/lib/sim/economy';
import {
  INSTRUMENTS,
  advanceMarketPrices,
  buyAsset,
  calculatePassiveDividends,
  calculatePortfolioValue,
  initialMarketPrices,
  isValidInstrumentId,
  listInstruments,
  round2,
  sellAsset,
} from '@/lib/sim/investments';
import { INSTRUMENT_IDS } from '@/lib/sim/types';

describe('Financial Investments & Market Engine', () => {
  it('defines all 5 instruments with valid initial prices and metadata', () => {
    expect(INSTRUMENT_IDS).toEqual([
      'index_etf',
      'ai_tech_stock',
      'treasury_bond',
      'venture_fund',
      'reit_campus',
    ]);

    const list = listInstruments();
    expect(list).toHaveLength(5);

    const prices = initialMarketPrices();
    for (const id of INSTRUMENT_IDS) {
      expect(isValidInstrumentId(id)).toBe(true);
      expect(prices[id]).toBe(INSTRUMENTS[id].initialPrice);
      expect(prices[id]).toBeGreaterThanOrEqual(10);
    }
    expect(isValidInstrumentId('crypto_rug')).toBe(false);
  });

  it('produces deterministic market prices that stay >= 10 over many ticks', () => {
    const startPrices = initialMarketPrices();
    const runA = advanceMarketPrices(startPrices, 1, 1.25);
    const runB = advanceMarketPrices(startPrices, 1, 1.25);
    expect(runA).toEqual(runB);

    let prices = startPrices;
    for (let tick = 1; tick <= 200; tick++) {
      prices = advanceMarketPrices(prices, tick, 2.0);
      for (const id of INSTRUMENT_IDS) {
        expect(prices[id]).toBeGreaterThanOrEqual(10);
        expect(Number.isFinite(prices[id])).toBe(true);
      }
    }
  });

  it('rounds monetary math cleanly with round2 to prevent float drift', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3);
    expect(round2(1.005)).toBe(1.01);
    expect(round2(999.994)).toBe(999.99);
  });

  it('validates integer share quantities and instrument IDs on buy/sell', () => {
    const game = createInitialGameState({ businessType: 'investments' });

    const unknownBuy = buyAsset(game, 'bad_ticker', 1);
    expect(unknownBuy.ok).toBe(false);
    if (!unknownBuy.ok) expect(unknownBuy.error).toBe('UNKNOWN_INSTRUMENT');

    const unknownSell = sellAsset(game, 'bad_ticker', 1);
    expect(unknownSell.ok).toBe(false);
    if (!unknownSell.ok) expect(unknownSell.error).toBe('UNKNOWN_INSTRUMENT');

    for (const badQty of [0, -2, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const b = buyAsset(game, 'index_etf', badQty);
      expect(b.ok).toBe(false);
      if (!b.ok) expect(b.error).toBe('INVALID_QUANTITY');

      const s = sellAsset(game, 'index_etf', badQty);
      expect(s.ok).toBe(false);
      if (!s.ok) expect(s.error).toBe('INVALID_QUANTITY');
    }

    const tooExpensive = buyAsset(game, 'venture_fund', 3); // 3 * 400 = 1200 > 1000
    expect(tooExpensive.ok).toBe(false);
    if (!tooExpensive.ok) expect(tooExpensive.error).toBe('INSUFFICIENT_FUNDS');

    const sellUnowned = sellAsset(game, 'index_etf', 1);
    expect(sellUnowned.ok).toBe(false);
    if (!sellUnowned.ok) expect(sellUnowned.error).toBe('INSUFFICIENT_SHARES');
  });

  it('computes weighted avgCost, portfolioValue, netWorth, dividends, and partial/full sells accurately', () => {
    let game = createInitialGameState({ businessType: 'bank' });

    // Buy 2 shares of index_etf at $100 -> cash 800, avgCost 100
    const buy1 = buyAsset(game, 'index_etf', 2);
    expect(buy1.ok).toBe(true);
    if (!buy1.ok) throw new Error('expected buy1');
    game = buy1.state;
    expect(game.cash).toBe(800);
    expect(game.portfolio.index_etf).toEqual({ shares: 2, avgCost: 100 });
    expect(game.portfolioValue).toBe(200);
    expect(game.netWorth).toBe(1000);

    // Simulate price change on index_etf to $130 and buy 1 more share
    const modifiedGame = {
      ...game,
      marketPrices: { ...game.marketPrices, index_etf: 130 },
    };
    const buy2 = buyAsset(modifiedGame, 'index_etf', 1);
    expect(buy2.ok).toBe(true);
    if (!buy2.ok) throw new Error('expected buy2');
    game = buy2.state;
    // Weighted avg: (2*100 + 1*130)/3 = 330/3 = 110
    expect(game.portfolio.index_etf).toEqual({ shares: 3, avgCost: 110 });
    expect(game.cash).toBe(670);
    expect(game.portfolioValue).toBe(390);
    expect(game.netWorth).toBe(1060);

    // Sell 1 share at $130 -> 2 shares left, avgCost preserved at 110
    const sell1 = sellAsset(game, 'index_etf', 1);
    expect(sell1.ok).toBe(true);
    if (!sell1.ok) throw new Error('expected sell1');
    game = sell1.state;
    expect(game.cash).toBe(800);
    expect(game.portfolio.index_etf).toEqual({ shares: 2, avgCost: 110 });
    expect(game.portfolioValue).toBe(260);
    expect(game.netWorth).toBe(1060);

    // Sell remaining 2 shares -> position removed cleanly
    const sell2 = sellAsset(game, 'index_etf', 2);
    expect(sell2.ok).toBe(true);
    if (!sell2.ok) throw new Error('expected sell2');
    expect(sell2.state.portfolio.index_etf).toBeUndefined();
    expect(sell2.state.cash).toBe(1060);
    expect(sell2.state.portfolioValue).toBe(0);
    expect(sell2.state.netWorth).toBe(1060);

    // Verify dividend calculation on treasury_bond (0.6% yield) + reit_campus (0.9% yield)
    const divGame = buyAsset(sell2.state, 'treasury_bond', 5);
    expect(divGame.ok).toBe(true);
    if (!divGame.ok) throw new Error('expected bond buy');
    const divs = calculatePassiveDividends(
      divGame.state.portfolio,
      divGame.state.marketPrices
    );
    // 5 * 100 * 0.006 = 3.00
    expect(divs).toBe(3);
    expect(
      calculatePortfolioValue(divGame.state.portfolio, divGame.state.marketPrices)
    ).toBe(500);

    const ticked = advanceSimulationTick(divGame.state);
    expect(ticked.summary.dividendsEarned).toBe(3);
    expect(ticked.state.cash).toBeGreaterThan(divGame.state.cash);
  });
});
