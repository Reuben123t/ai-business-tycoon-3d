import { enrichGameState } from '../sim/economy';
import { initialMarketPrices, round2 } from '../sim/investments';
import {
  rankLeaderboardEntries,
  type UnrankedLeaderboardRow,
} from '../sim/leaderboard';
import type {
  AutomationLogEntry,
  BusinessTypeId,
  EmailActionOption,
  EmailCategory,
  EmailDirection,
  EmailRecord,
  EmailStatus,
  GameState,
  LeaderboardEntry,
  MarketPrices,
  PortfolioState,
  UpgradesState,
} from '../sim/types';
import { getSupabaseAdminClient, getSupabaseConfig } from './supabase';

export type PersistenceMode = 'supabase' | 'memory';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

interface MemoryStore {
  games: Map<string, GameState>;
  emails: Map<string, EmailRecord>;
  leaderboard: Map<string, UnrankedLeaderboardRow>;
}

declare global {
  var __aiBizMemoryStore: MemoryStore | undefined;
  var __aiBizGameLocks: Map<string, Promise<void>> | undefined;
}

function getMemoryStore(): MemoryStore {
  if (!globalThis.__aiBizMemoryStore) {
    globalThis.__aiBizMemoryStore = {
      games: new Map(),
      emails: new Map(),
      leaderboard: new Map(),
    };
  }
  return globalThis.__aiBizMemoryStore;
}

function getLockMap(): Map<string, Promise<void>> {
  if (!globalThis.__aiBizGameLocks) {
    globalThis.__aiBizGameLocks = new Map();
  }
  return globalThis.__aiBizGameLocks;
}

export function getPersistenceMode(): PersistenceMode {
  return getSupabaseConfig().configured ? 'supabase' : 'memory';
}

export async function withGameLock<T>(
  gameId: string,
  fn: () => Promise<T>
): Promise<T> {
  const locks = getLockMap();
  const previous = locks.get(gameId) ?? Promise.resolve();

  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });

  const tail = previous.then(() => current, () => current);
  locks.set(gameId, tail);

  await previous.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(gameId) === tail) {
      locks.delete(gameId);
    }
  }
}

interface DbGameRow {
  id: string;
  player_handle: string;
  business_type: BusinessTypeId;
  business_name: string;
  custom_focus: string | null;
  cash: number | string;
  reputation: number;
  business_level: number;
  tick_count: number;
  upgrades: UpgradesState;
  portfolio: PortfolioState;
  market_prices: MarketPrices;
  automation_log: AutomationLogEntry[];
  created_at: string;
  updated_at: string;
}

interface DbEmailRow {
  id: string;
  game_id: string;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  direction: EmailDirection;
  category: EmailCategory;
  status: EmailStatus;
  action_options: EmailActionOption[];
  chosen_action: string | null;
  ai_generated: boolean;
  created_at: string;
  acted_at: string | null;
}

interface DbLeaderboardRow {
  id: string;
  game_id: string | null;
  handle: string;
  business_type: BusinessTypeId;
  business_name: string;
  net_worth: number | string;
  cash: number | string;
  business_level: number;
  updated_at: string;
}

function fromDbGameRow(row: DbGameRow): GameState {
  return enrichGameState({
    id: row.id,
    playerHandle: row.player_handle,
    businessType: row.business_type,
    businessName: row.business_name,
    customFocus: row.custom_focus ?? null,
    cash: Number(row.cash),
    reputation: Number(row.reputation),
    businessLevel: Number(row.business_level),
    tickCount: Number(row.tick_count),
    upgrades: row.upgrades ?? {
      talent: 0,
      infrastructure: 0,
      marketing: 0,
      automation: 0,
    },
    portfolio: row.portfolio ?? {},
    marketPrices:
      row.market_prices && Object.keys(row.market_prices).length > 0
        ? row.market_prices
        : initialMarketPrices(),
    automationLog: Array.isArray(row.automation_log) ? row.automation_log : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function toDbGameRow(game: GameState): DbGameRow {
  return {
    id: game.id,
    player_handle: game.playerHandle,
    business_type: game.businessType,
    business_name: game.businessName,
    custom_focus: game.customFocus,
    cash: round2(game.cash),
    reputation: game.reputation,
    business_level: game.businessLevel,
    tick_count: game.tickCount,
    upgrades: game.upgrades,
    portfolio: game.portfolio,
    market_prices: game.marketPrices,
    automation_log: game.automationLog.slice(0, 30),
    created_at: game.createdAt,
    updated_at: game.updatedAt,
  };
}

function fromDbEmailRow(row: DbEmailRow): EmailRecord {
  return {
    id: row.id,
    gameId: row.game_id,
    sender: row.sender,
    recipient: row.recipient,
    subject: row.subject,
    body: row.body,
    direction: row.direction,
    category: row.category,
    status: row.status,
    actionOptions: Array.isArray(row.action_options) ? row.action_options : [],
    chosenAction: row.chosen_action ?? null,
    aiGenerated: Boolean(row.ai_generated),
    createdAt: row.created_at,
    actedAt: row.acted_at ?? null,
  };
}

function toDbEmailRow(email: EmailRecord): DbEmailRow {
  return {
    id: email.id,
    game_id: email.gameId,
    sender: email.sender,
    recipient: email.recipient,
    subject: email.subject,
    body: email.body,
    direction: email.direction,
    category: email.category,
    status: email.status,
    action_options: email.actionOptions,
    chosen_action: email.chosenAction,
    ai_generated: email.aiGenerated,
    created_at: email.createdAt,
    acted_at: email.actedAt,
  };
}

function fromDbLeaderboardRow(row: DbLeaderboardRow): UnrankedLeaderboardRow {
  return {
    id: row.id,
    gameId: row.game_id ?? null,
    handle: row.handle,
    businessType: row.business_type,
    businessName: row.business_name,
    netWorth: round2(Number(row.net_worth)),
    cash: round2(Number(row.cash)),
    businessLevel: Number(row.business_level),
    updatedAt: row.updated_at,
  };
}

export async function createGameRecord(
  game: GameState,
  starterEmails: EmailRecord[]
): Promise<{ game: GameState; emails: EmailRecord[] }> {
  const client = getSupabaseAdminClient();
  if (!client) {
    const store = getMemoryStore();
    store.games.set(game.id, game);
    for (const email of starterEmails) {
      store.emails.set(email.id, email);
    }
    return {
      game,
      emails: [...starterEmails].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
    };
  }

  const { data: insertedGame, error: gameError } = await client
    .from('games')
    .insert(toDbGameRow(game))
    .select('*')
    .single();

  if (gameError || !insertedGame) {
    throw new Error(`Failed to persist game: ${gameError?.message ?? 'Unknown error'}`);
  }

  let persistedEmails: EmailRecord[] = [];
  if (starterEmails.length > 0) {
    const { data: insertedEmails, error: emailsError } = await client
      .from('emails')
      .insert(starterEmails.map(toDbEmailRow))
      .select('*');

    if (emailsError) {
      throw new Error(`Failed to seed starter emails: ${emailsError.message}`);
    }
    persistedEmails = (insertedEmails as DbEmailRow[])
      .map(fromDbEmailRow)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }

  return {
    game: fromDbGameRow(insertedGame as DbGameRow),
    emails: persistedEmails,
  };
}

export async function getGameById(gameId: string): Promise<GameState | null> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return getMemoryStore().games.get(gameId) ?? null;
  }
  if (!isUuid(gameId)) {
    return null;
  }

  const { data, error } = await client
    .from('games')
    .select('*')
    .eq('id', gameId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load game: ${error.message}`);
  }
  return data ? fromDbGameRow(data as DbGameRow) : null;
}

export async function saveGame(game: GameState): Promise<GameState> {
  const client = getSupabaseAdminClient();
  if (!client) {
    getMemoryStore().games.set(game.id, game);
    return game;
  }

  const payload = toDbGameRow(game);
  const { data, error } = await client
    .from('games')
    .update({
      player_handle: payload.player_handle,
      business_name: payload.business_name,
      cash: payload.cash,
      reputation: payload.reputation,
      business_level: payload.business_level,
      tick_count: payload.tick_count,
      upgrades: payload.upgrades,
      portfolio: payload.portfolio,
      market_prices: payload.market_prices,
      automation_log: payload.automation_log,
      updated_at: payload.updated_at,
    })
    .eq('id', game.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Failed to save game: ${error?.message ?? 'Unknown error'}`);
  }

  return fromDbGameRow(data as DbGameRow);
}

export async function listEmailsByGame(gameId: string): Promise<EmailRecord[]> {
  const client = getSupabaseAdminClient();
  if (!client) {
    const store = getMemoryStore();
    return Array.from(store.emails.values())
      .filter((e) => e.gameId === gameId)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
  }
  if (!isUuid(gameId)) {
    return [];
  }

  const { data, error } = await client
    .from('emails')
    .select('*')
    .eq('game_id', gameId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to list emails: ${error.message}`);
  }

  return ((data as DbEmailRow[]) ?? []).map(fromDbEmailRow);
}

export async function getEmailById(emailId: string): Promise<EmailRecord | null> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return getMemoryStore().emails.get(emailId) ?? null;
  }
  if (!isUuid(emailId)) {
    return null;
  }

  const { data, error } = await client
    .from('emails')
    .select('*')
    .eq('id', emailId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load email: ${error.message}`);
  }

  return data ? fromDbEmailRow(data as DbEmailRow) : null;
}

export async function insertEmails(emails: EmailRecord[]): Promise<EmailRecord[]> {
  if (emails.length === 0) return [];
  const client = getSupabaseAdminClient();
  if (!client) {
    const store = getMemoryStore();
    for (const email of emails) {
      store.emails.set(email.id, email);
    }
    return emails;
  }

  const { data, error } = await client
    .from('emails')
    .insert(emails.map(toDbEmailRow))
    .select('*');

  if (error) {
    throw new Error(`Failed to insert emails: ${error.message}`);
  }

  return ((data as DbEmailRow[]) ?? []).map(fromDbEmailRow);
}

export async function saveEmail(email: EmailRecord): Promise<EmailRecord> {
  const client = getSupabaseAdminClient();
  if (!client) {
    getMemoryStore().emails.set(email.id, email);
    return email;
  }

  const { data, error } = await client
    .from('emails')
    .update({
      status: email.status,
      chosen_action: email.chosenAction,
      acted_at: email.actedAt,
    })
    .eq('id', email.id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Failed to update email: ${error?.message ?? 'Unknown error'}`);
  }

  return fromDbEmailRow(data as DbEmailRow);
}

export async function markEmailRead(
  emailId: string,
  gameId?: string
): Promise<EmailRecord | null> {
  const client = getSupabaseAdminClient();
  if (client && (!isUuid(emailId) || (gameId && !isUuid(gameId)))) {
    return null;
  }

  const initial = await getEmailById(emailId);
  if (!initial) return null;
  if (gameId && initial.gameId !== gameId) return null;

  return withGameLock(initial.gameId, async () => {
    const existing = await getEmailById(emailId);
    if (!existing) return null;
    if (gameId && existing.gameId !== gameId) return null;

    if (existing.status !== 'unread') {
      return existing;
    }

    if (!client) {
      const updated: EmailRecord = {
        ...existing,
        status: 'read',
      };
      getMemoryStore().emails.set(updated.id, updated);
      return updated;
    }

    const { data, error } = await client
      .from('emails')
      .update({ status: 'read' })
      .eq('id', existing.id)
      .eq('status', 'unread')
      .select('*')
      .maybeSingle();

    if (error) {
      throw new Error(`Failed to mark email read: ${error.message}`);
    }

    if (data) {
      return fromDbEmailRow(data as DbEmailRow);
    }

    return await getEmailById(existing.id);
  });
}

export async function listLeaderboard(limit = 25): Promise<LeaderboardEntry[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const client = getSupabaseAdminClient();
  if (!client) {
    const rows = Array.from(getMemoryStore().leaderboard.values());
    return rankLeaderboardEntries(rows).slice(0, safeLimit);
  }

  const { data, error } = await client
    .from('leaderboard')
    .select('id, game_id, handle, business_type, business_name, net_worth, cash, business_level, updated_at')
    .order('net_worth', { ascending: false })
    .order('business_level', { ascending: false })
    .order('updated_at', { ascending: true })
    .limit(safeLimit);

  if (error) {
    throw new Error(`Failed to load leaderboard: ${error.message}`);
  }

  const rows = ((data as DbLeaderboardRow[]) ?? []).map(fromDbLeaderboardRow);
  return rankLeaderboardEntries(rows);
}

export async function upsertLeaderboardRow(
  row: UnrankedLeaderboardRow
): Promise<UnrankedLeaderboardRow> {
  const client = getSupabaseAdminClient();
  if (!client) {
    const store = getMemoryStore();
    if (row.gameId) {
      for (const [key, existing] of store.leaderboard.entries()) {
        if (existing.gameId === row.gameId) {
          const updated = { ...row, id: existing.id };
          store.leaderboard.set(key, updated);
          return updated;
        }
      }
    }
    store.leaderboard.set(row.id, row);
    return row;
  }

  const dbPayload = {
    id: row.id,
    game_id: row.gameId,
    handle: row.handle,
    business_type: row.businessType,
    business_name: row.businessName,
    net_worth: round2(row.netWorth),
    cash: round2(row.cash),
    business_level: row.businessLevel,
    updated_at: row.updatedAt,
  };

  if (row.gameId) {
    if (!isUuid(row.gameId)) {
      throw new Error('Invalid gameId format for leaderboard entry.');
    }
    const { data, error } = await client
      .from('leaderboard')
      .upsert(dbPayload, { onConflict: 'game_id' })
      .select('id, game_id, handle, business_type, business_name, net_worth, cash, business_level, updated_at')
      .single();

    if (error || !data) {
      throw new Error(`Failed to upsert leaderboard entry: ${error?.message ?? 'Unknown error'}`);
    }
    return fromDbLeaderboardRow(data as DbLeaderboardRow);
  }

  const { data, error } = await client
    .from('leaderboard')
    .insert(dbPayload)
    .select('id, game_id, handle, business_type, business_name, net_worth, cash, business_level, updated_at')
    .single();

  if (error || !data) {
    throw new Error(`Failed to insert leaderboard entry: ${error?.message ?? 'Unknown error'}`);
  }
  return fromDbLeaderboardRow(data as DbLeaderboardRow);
}
