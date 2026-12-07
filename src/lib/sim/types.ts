export const BUSINESS_TYPE_IDS = [
  'software',
  'finance',
  'investments',
  'bank',
  'college',
  'ai_lab',
  'custom',
] as const;

export type BusinessTypeId = (typeof BUSINESS_TYPE_IDS)[number];

export const UPGRADE_TRACKS = [
  'talent',
  'infrastructure',
  'marketing',
  'automation',
] as const;

export type UpgradeTrack = (typeof UPGRADE_TRACKS)[number];

export type UpgradesState = Record<UpgradeTrack, number>;

export const INSTRUMENT_IDS = [
  'index_etf',
  'ai_tech_stock',
  'treasury_bond',
  'venture_fund',
  'reit_campus',
] as const;

export type InstrumentId = (typeof INSTRUMENT_IDS)[number];

export interface PortfolioPosition {
  shares: number;
  avgCost: number;
}

export type PortfolioState = Partial<Record<InstrumentId, PortfolioPosition>>;

export type MarketPrices = Record<InstrumentId, number>;

export type EmailDirection = 'inbound' | 'outbound';
export type EmailCategory =
  | 'opportunity'
  | 'client'
  | 'crisis'
  | 'market'
  | 'operations'
  | 'player';
export type EmailStatus = 'unread' | 'read' | 'acted' | 'sent';

export interface EmailActionOption {
  id: string;
  label: string;
  cashDelta: number;
  reputationDelta: number;
  summary: string;
  requiresFunds?: boolean;
}

export interface EmailRecord {
  id: string;
  gameId: string;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  direction: EmailDirection;
  category: EmailCategory;
  status: EmailStatus;
  actionOptions: EmailActionOption[];
  chosenAction: string | null;
  aiGenerated: boolean;
  createdAt: string;
  actedAt: string | null;
}

export type AutomationPolicy = 'balanced' | 'growth' | 'conservative';
export type AiProviderId =
  | 'openai'
  | 'gemini'
  | 'anthropic'
  | 'openai-compatible';

export interface AutomationLogEntry {
  id: string;
  timestamp: string;
  mode: 'ai' | 'fallback';
  provider?: string;
  summary: string;
  actionsTaken: string[];
  workAction?: string;
}

export interface GameState {
  id: string;
  playerHandle: string;
  businessType: BusinessTypeId;
  businessName: string;
  customFocus: string | null;
  cash: number;
  reputation: number;
  businessLevel: number;
  tickCount: number;
  upgrades: UpgradesState;
  portfolio: PortfolioState;
  marketPrices: MarketPrices;
  automationLog: AutomationLogEntry[];
  portfolioValue: number;
  businessAssetValue: number;
  totalUpgradeSpend: number;
  netWorth: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessUpgradeTrackMeta {
  label: string;
  description: string;
}

export interface StarterEmailTemplate {
  sender: string;
  subject: string;
  body: string;
  category: EmailCategory;
  actionOptions: EmailActionOption[];
}

export interface BusinessThemeColors {
  primary: string;
  accent: string;
  floor: string;
  sky: string;
}

export type Scene3DStyle =
  | 'saas_studio'
  | 'trading_floor'
  | 'hedge_penthouse'
  | 'marble_vault'
  | 'academic_quad'
  | 'neural_chamber'
  | 'modular_hq';

export interface BusinessTypeDefinition {
  id: BusinessTypeId;
  name: string;
  tagline: string;
  baseTickIncome: number;
  volatilityBias: number;
  themeColors: BusinessThemeColors;
  threeDStyle: Scene3DStyle;
  upgradeTracks: Record<UpgradeTrack, BusinessUpgradeTrackMeta>;
  starterEmails: StarterEmailTemplate[];
}

export interface InstrumentDefinition {
  id: InstrumentId;
  name: string;
  ticker: string;
  initialPrice: number;
  expectedReturn: number;
  volatility: number;
  dividendYield: number;
  riskLabel: 'Low' | 'Moderate' | 'High';
  description: string;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  gameId: string | null;
  handle: string;
  businessType: BusinessTypeId;
  businessName: string;
  netWorth: number;
  cash: number;
  businessLevel: number;
  updatedAt: string;
}

export type StationId =
  | 'email'
  | 'upgrades'
  | 'investments'
  | 'automation'
  | 'leaderboard';

export type GamePatchAction =
  | { action: 'tick' }
  | { action: 'upgrade'; track: UpgradeTrack }
  | { action: 'buy_asset'; instrumentId: InstrumentId; shares: number }
  | { action: 'sell_asset'; instrumentId: InstrumentId; shares: number }
  | { action: 'update_profile'; playerHandle?: string; businessName?: string };

export interface AutomationEmailDecision {
  emailId: string;
  actionId: string;
  reason: string;
  reply?: {
    recipient: string;
    subject: string;
    body: string;
  };
}

export interface AutomationWorkAction {
  type: 'tick' | 'upgrade' | 'invest' | 'none';
  track?: UpgradeTrack;
  instrumentId?: InstrumentId;
  shares?: number;
  reason?: string;
}

export interface TickSummary {
  tickCount: number;
  revenueEarned: number;
  dividendsEarned: number;
  netWorth: number;
}
