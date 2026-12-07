import { describe, expect, it } from 'vitest';
import {
  BUSINESS_CATALOG,
  getBusinessDefinition,
  isValidBusinessType,
  listBusinessDefinitions,
} from '@/lib/sim/catalog';
import {
  MAX_UPGRADE_TIER,
  STARTING_BUSINESS_LEVEL,
  STARTING_CASH,
  STARTING_REPUTATION,
  UPGRADE_BASE_COSTS,
  advanceSimulationTick,
  calculateTickRevenue,
  clampReputation,
  computeBusinessAssetValue,
  computeBusinessLevel,
  createInitialGameState,
  purchaseUpgrade,
  sanitizeTextField,
  totalUpgradeSpend,
  upgradeCost,
} from '@/lib/sim/economy';
import { BUSINESS_TYPE_IDS, UPGRADE_TRACKS } from '@/lib/sim/types';

describe('Core Business Economy & Simulation', () => {
  it('initializes every new game with $1,000 cash, $1,000 net worth, level 1, and reputation 50', () => {
    expect(STARTING_CASH).toBe(1000);
    expect(STARTING_REPUTATION).toBe(50);
    expect(STARTING_BUSINESS_LEVEL).toBe(1);

    const game = createInitialGameState({
      businessType: 'software',
      playerHandle: 'Alice',
      businessName: 'CloudForge',
    });

    expect(game.cash).toBe(1000);
    expect(game.netWorth).toBe(1000);
    expect(game.portfolioValue).toBe(0);
    expect(game.businessAssetValue).toBe(0);
    expect(game.totalUpgradeSpend).toBe(0);
    expect(game.reputation).toBe(50);
    expect(game.businessLevel).toBe(1);
    expect(game.tickCount).toBe(0);
    expect(game.upgrades).toEqual({
      talent: 0,
      infrastructure: 0,
      marketing: 0,
      automation: 0,
    });
  });

  it('supports all 7 required business types with distinct definitions and starter emails', () => {
    expect(BUSINESS_TYPE_IDS).toEqual([
      'software',
      'finance',
      'investments',
      'bank',
      'college',
      'ai_lab',
      'custom',
    ]);

    const defs = listBusinessDefinitions();
    expect(defs).toHaveLength(7);

    for (const id of BUSINESS_TYPE_IDS) {
      expect(isValidBusinessType(id)).toBe(true);
      const def = getBusinessDefinition(id);
      expect(def.id).toBe(id);
      expect(def.baseTickIncome).toBeGreaterThan(0);
      expect(def.starterEmails).toHaveLength(3);
      expect(Object.keys(def.upgradeTracks)).toEqual([...UPGRADE_TRACKS]);

      const state = createInitialGameState({
        businessType: id,
        customFocus: id === 'custom' ? 'Quantum Robotics' : undefined,
      });
      expect(state.businessType).toBe(id);
      expect(state.cash).toBe(1000);
      expect(state.netWorth).toBe(1000);
      if (id === 'custom') {
        expect(state.customFocus).toBe('Quantum Robotics');
      }
    }

    expect(isValidBusinessType('unknown_biz')).toBe(false);
    expect(BUSINESS_CATALOG.software.name).toBe('Software Company');
    expect(BUSINESS_CATALOG.college.name).toBe('College / University');
  });

  it('computes deterministic upgrade costs and business level formula', () => {
    for (const track of UPGRADE_TRACKS) {
      expect(upgradeCost(track, 0)).toBe(UPGRADE_BASE_COSTS[track]);
      expect(upgradeCost(track, 1)).toBe(
        Math.round(UPGRADE_BASE_COSTS[track] * Math.pow(1.65, 1))
      );
      expect(upgradeCost(track, 4)).toBe(
        Math.round(UPGRADE_BASE_COSTS[track] * Math.pow(1.65, 4))
      );
    }

    expect(
      computeBusinessLevel({
        talent: 0,
        infrastructure: 0,
        marketing: 0,
        automation: 0,
      })
    ).toBe(1);
    expect(
      computeBusinessLevel({
        talent: 1,
        infrastructure: 0,
        marketing: 0,
        automation: 0,
      })
    ).toBe(1);
    expect(
      computeBusinessLevel({
        talent: 1,
        infrastructure: 1,
        marketing: 0,
        automation: 0,
      })
    ).toBe(2);
    expect(
      computeBusinessLevel({
        talent: 5,
        infrastructure: 5,
        marketing: 5,
        automation: 5,
      })
    ).toBe(11);
  });

  it('enforces INSUFFICIENT_FUNDS, INVALID_TRACK, and MAX_TIER_REACHED without mutating state', () => {
    const state = createInitialGameState({ businessType: 'finance' });

    const invalidRes = purchaseUpgrade(state, 'nonexistent');
    expect(invalidRes.ok).toBe(false);
    if (!invalidRes.ok) {
      expect(invalidRes.error).toBe('INVALID_TRACK');
    }

    // Buy talent tier 1 (cost 250 -> cash 750)
    const r1 = purchaseUpgrade(state, 'talent');
    expect(r1.ok).toBe(true);
    if (!r1.ok) throw new Error('expected upgrade to succeed');
    expect(r1.newTier).toBe(1);
    expect(r1.cost).toBe(250);
    expect(r1.state.cash).toBe(750);
    expect(r1.state.upgrades.talent).toBe(1);
    expect(r1.state.totalUpgradeSpend).toBe(250);
    expect(r1.state.businessAssetValue).toBe(187.5);
    expect(r1.state.netWorth).toBe(937.5);

    // Drain cash below next upgrade cost (413)
    const poorState = { ...r1.state, cash: 100 };
    const poorRes = purchaseUpgrade(poorState, 'talent');
    expect(poorRes.ok).toBe(false);
    if (!poorRes.ok) {
      expect(poorRes.error).toBe('INSUFFICIENT_FUNDS');
    }
    expect(poorState.upgrades.talent).toBe(1);
    expect(poorState.cash).toBe(100);

    // Max out marketing track to tier 5 and verify marketing boosts reputation +8 per tier
    let richState = { ...state, cash: 100000 };
    for (let i = 0; i < MAX_UPGRADE_TIER; i++) {
      const res = purchaseUpgrade(richState, 'marketing');
      expect(res.ok).toBe(true);
      if (res.ok) richState = res.state;
    }
    expect(richState.upgrades.marketing).toBe(5);
    // 50 + 5*8 = 90
    expect(richState.reputation).toBe(90);
    expect(richState.businessLevel).toBe(3); // 1 + floor(5/2)
    expect(totalUpgradeSpend(richState.upgrades)).toBeGreaterThan(0);
    expect(
      computeBusinessAssetValue(richState.upgrades, richState.businessLevel)
    ).toBeGreaterThan(0);

    const maxedRes = purchaseUpgrade(richState, 'marketing');
    expect(maxedRes.ok).toBe(false);
    if (!maxedRes.ok) {
      expect(maxedRes.error).toBe('MAX_TIER_REACHED');
    }
  });

  it('advances simulation ticks deterministically and grows cash, tickCount, and market prices', () => {
    const start = createInitialGameState({ businessType: 'ai_lab' });
    const expectedRev = calculateTickRevenue(start);
    // baseTickIncome=85, upgrades=0, rep=50 -> factor = 0.75 + 50/200 = 1.0
    expect(expectedRev).toBe(85);

    const tick1 = advanceSimulationTick(start);
    expect(tick1.state.tickCount).toBe(1);
    expect(tick1.summary.tickCount).toBe(1);
    expect(tick1.summary.revenueEarned).toBe(85);
    expect(tick1.summary.dividendsEarned).toBe(0);
    expect(tick1.state.cash).toBe(1085);
    expect(tick1.state.netWorth).toBe(1085);

    // Repeatability: advancing identical starting states produces identical tick states
    const tick1Repeat = advanceSimulationTick(start);
    expect(tick1Repeat.summary).toEqual(tick1.summary);
    expect(tick1Repeat.state.marketPrices).toEqual(tick1.state.marketPrices);
  });

  it('clamps reputation between 0 and 100 and sanitizes text fields', () => {
    expect(clampReputation(-25)).toBe(0);
    expect(clampReputation(0)).toBe(0);
    expect(clampReputation(67.4)).toBe(67);
    expect(clampReputation(150)).toBe(100);
    expect(clampReputation(Number.NaN)).toBe(STARTING_REPUTATION);

    expect(sanitizeTextField('  <Alice>\n\tDev  ', 'Fallback', 24)).toBe('AliceDev');
    expect(sanitizeTextField('  <Alice>   Dev  ', 'Fallback', 24)).toBe('Alice Dev');
    expect(sanitizeTextField('   ', 'Fallback', 24)).toBe('Fallback');
    expect(sanitizeTextField(null, 'Fallback', 24)).toBe('Fallback');
  });
});
