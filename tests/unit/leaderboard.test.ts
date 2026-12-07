import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/lib/sim/economy';
import {
  buildLeaderboardRowFromGame,
  buildStatelessLeaderboardRow,
  rankLeaderboardEntries,
  sanitizeHandle,
  validateHandle,
  type UnrankedLeaderboardRow,
} from '@/lib/sim/leaderboard';

describe('Leaderboard Validation & Ranking', () => {
  it('sanitizes and validates handles (2..24 chars, strips control/HTML chars)', () => {
    expect(sanitizeHandle('  <script>Ada</script>  ')).toBe('scriptAda/script');
    expect(sanitizeHandle('A\u0000B\nC')).toBe('ABC');

    expect(validateHandle('A').ok).toBe(false);
    expect(validateHandle('   ').ok).toBe(false);
    expect(validateHandle('x'.repeat(25)).ok).toBe(false);
    expect(validateHandle(123).ok).toBe(false);

    const okRes = validateHandle('  TopFounder_01  ');
    expect(okRes).toEqual({ ok: true, handle: 'TopFounder_01' });
  });

  it('sorts by netWorth DESC, businessLevel DESC, updatedAt ASC and assigns 1-based rank', () => {
    const rows: UnrankedLeaderboardRow[] = [
      {
        id: 'r1',
        gameId: null,
        handle: 'Third',
        businessType: 'software',
        businessName: 'SoftCo',
        netWorth: 2500,
        cash: 1500,
        businessLevel: 3,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'r2',
        gameId: null,
        handle: 'First',
        businessType: 'investments',
        businessName: 'AlphaFund',
        netWorth: 5000,
        cash: 3000,
        businessLevel: 2,
        updatedAt: '2026-01-01T00:05:00.000Z',
      },
      {
        id: 'r3',
        gameId: null,
        handle: 'SecondTieLater',
        businessType: 'bank',
        businessName: 'VaultBank',
        netWorth: 2500,
        cash: 1000,
        businessLevel: 4,
        updatedAt: '2026-01-01T00:02:00.000Z',
      },
      {
        id: 'r4',
        gameId: null,
        handle: 'SecondTieEarlier',
        businessType: 'college',
        businessName: 'ApexU',
        netWorth: 2500,
        cash: 1000,
        businessLevel: 4,
        updatedAt: '2026-01-01T00:01:00.000Z',
      },
    ];

    const ranked = rankLeaderboardEntries(rows);
    expect(ranked.map((r) => ({ rank: r.rank, handle: r.handle }))).toEqual([
      { rank: 1, handle: 'First' },
      { rank: 2, handle: 'SecondTieEarlier' },
      { rank: 3, handle: 'SecondTieLater' },
      { rank: 4, handle: 'Third' },
    ]);
    expect(ranked[0].rank).toBe(1);
  });

  it('builds authoritative leaderboard rows from GameState and validates stateless rows', () => {
    const game = createInitialGameState({
      businessType: 'college',
      businessName: 'Horizon Tech U',
    });

    const row = buildLeaderboardRowFromGame(game, 'DeanReuben');
    expect(row.gameId).toBe(game.id);
    expect(row.handle).toBe('DeanReuben');
    expect(row.businessType).toBe('college');
    expect(row.businessName).toBe('Horizon Tech U');
    expect(row.netWorth).toBe(1000);
    expect(row.cash).toBe(1000);
    expect(row.businessLevel).toBe(1);

    const badNetWorth = buildStatelessLeaderboardRow({
      handle: 'Tester',
      netWorth: -10,
      cash: 100,
      businessLevel: 1,
    });
    expect(badNetWorth.ok).toBe(false);

    const badLevel = buildStatelessLeaderboardRow({
      handle: 'Tester',
      netWorth: 1000,
      cash: 1000,
      businessLevel: 0,
    });
    expect(badLevel.ok).toBe(false);

    const validStateless = buildStatelessLeaderboardRow({
      handle: 'Tester',
      businessType: 'ai_lab',
      businessName: 'NeuralWorks',
      netWorth: 1234.567,
      cash: 900,
      businessLevel: 2,
    });
    expect(validStateless.ok).toBe(true);
    if (validStateless.ok) {
      expect(validStateless.row.netWorth).toBe(1234.57);
      expect(validStateless.row.gameId).toBeNull();
    }
  });
});
