import crypto from 'node:crypto';
import { getBusinessDefinition, isValidBusinessType } from './catalog';
import { round2 } from './investments';
import type { BusinessTypeId, GameState, LeaderboardEntry } from './types';

export function sanitizeHandle(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateHandle(
  raw: unknown
):
  | { ok: true; handle: string }
  | { ok: false; error: 'INVALID_HANDLE'; message: string } {
  const handle = sanitizeHandle(raw);
  if (handle.length < 2 || handle.length > 24) {
    return {
      ok: false,
      error: 'INVALID_HANDLE',
      message: 'Handle must be between 2 and 24 characters.',
    };
  }
  return { ok: true, handle };
}

export type UnrankedLeaderboardRow = Omit<LeaderboardEntry, 'rank'>;

export function rankLeaderboardEntries(
  rows: UnrankedLeaderboardRow[]
): LeaderboardEntry[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
    if (b.businessLevel !== a.businessLevel) return b.businessLevel - a.businessLevel;
    return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
  });

  return sorted.map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
}

export function buildLeaderboardRowFromGame(
  game: GameState,
  handle: string
): UnrankedLeaderboardRow {
  return {
    id: crypto.randomUUID(),
    gameId: game.id,
    handle,
    businessType: game.businessType,
    businessName: game.businessName,
    netWorth: round2(game.netWorth),
    cash: round2(game.cash),
    businessLevel: game.businessLevel,
    updatedAt: new Date().toISOString(),
  };
}

export const MAX_LEADERBOARD_AMOUNT = 1e14;
export const MAX_LEADERBOARD_LEVEL = 10000;

export function buildStatelessLeaderboardRow(input: {
  handle: string;
  businessType?: unknown;
  businessName?: unknown;
  netWorth?: unknown;
  cash?: unknown;
  businessLevel?: unknown;
}):
  | { ok: true; row: UnrankedLeaderboardRow }
  | { ok: false; error: string; message: string } {
  const netWorth = input.netWorth;
  const cash = input.cash;
  const businessLevel =
    input.businessLevel === undefined ? 1 : input.businessLevel;

  if (
    typeof netWorth !== 'number' ||
    !Number.isFinite(netWorth) ||
    netWorth < 0 ||
    netWorth > MAX_LEADERBOARD_AMOUNT
  ) {
    return {
      ok: false,
      error: 'INVALID_SCORE',
      message: `netWorth must be a finite number between 0 and ${MAX_LEADERBOARD_AMOUNT}.`,
    };
  }
  if (
    typeof cash !== 'number' ||
    !Number.isFinite(cash) ||
    cash < 0 ||
    cash > MAX_LEADERBOARD_AMOUNT
  ) {
    return {
      ok: false,
      error: 'INVALID_SCORE',
      message: `cash must be a finite number between 0 and ${MAX_LEADERBOARD_AMOUNT}.`,
    };
  }
  if (
    typeof businessLevel !== 'number' ||
    !Number.isInteger(businessLevel) ||
    businessLevel < 1 ||
    businessLevel > MAX_LEADERBOARD_LEVEL
  ) {
    return {
      ok: false,
      error: 'INVALID_SCORE',
      message: `businessLevel must be an integer between 1 and ${MAX_LEADERBOARD_LEVEL}.`,
    };
  }

  const businessType: BusinessTypeId = isValidBusinessType(input.businessType)
    ? input.businessType
    : 'software';
  const def = getBusinessDefinition(businessType);
  const rawName = sanitizeHandle(input.businessName);
  const businessName = rawName ? rawName.slice(0, 48) : def.name;

  return {
    ok: true,
    row: {
      id: crypto.randomUUID(),
      gameId: null,
      handle: input.handle,
      businessType,
      businessName,
      netWorth: round2(netWorth),
      cash: round2(cash),
      businessLevel,
      updatedAt: new Date().toISOString(),
    },
  };
}
