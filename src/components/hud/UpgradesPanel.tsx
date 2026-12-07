'use client';

import React, { useState } from 'react';
import { ArrowUpCircle, X, Zap } from 'lucide-react';
import { getBusinessDefinition } from '@/lib/sim/catalog';
import { UPGRADE_TRACKS, type GameState, type UpgradeTrack } from '@/lib/sim/types';

export interface UpgradesPanelProps {
  open: boolean;
  game: GameState;
  onClose: () => void;
  onGameUpdated: (game: GameState, message: string) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const MAX_TIER = 5;
const BASE_COSTS: Record<UpgradeTrack, number> = {
  talent: 250,
  infrastructure: 350,
  marketing: 300,
  automation: 450,
};

function getUpgradeCost(track: UpgradeTrack, currentTier: number): number {
  return Math.round(BASE_COSTS[track] * Math.pow(1.65, Math.max(0, currentTier)));
}

function estimateTickRevenue(game: GameState, upgradesOverride?: GameState['upgrades']): number {
  const def = getBusinessDefinition(game.businessType);
  const upg = upgradesOverride ?? game.upgrades;
  const baseMult = 1 + 0.35 * upg.talent + 0.45 * upg.infrastructure;
  const autoMult = 1 + 0.25 * upg.automation;
  const repFactor = 0.75 + game.reputation / 200;
  return Math.round(def.baseTickIncome * baseMult * autoMult * repFactor * 100) / 100;
}

export default function UpgradesPanel({
  open,
  game,
  onClose,
  onGameUpdated,
  onNotify,
}: UpgradesPanelProps) {
  const [purchasing, setPurchasing] = useState<UpgradeTrack | null>(null);

  if (!open) return null;

  const def = getBusinessDefinition(game.businessType);
  const currentTickRev = estimateTickRevenue(game);

  const handleUpgrade = async (track: UpgradeTrack) => {
    setPurchasing(track);
    try {
      const res = await fetch(`/api/game/${game.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'upgrade', track }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        game?: GameState;
        summary?: { track: string; newTier: number; cost: number };
        message?: string;
      };
      if (!res.ok || !data.ok || !data.game) {
        onNotify(data.message ?? 'Upgrade failed.', 'error');
        return;
      }
      onGameUpdated(
        data.game,
        `Upgraded ${def.upgradeTracks[track].label} to Tier ${data.summary?.newTier ?? ''}!`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Network error upgrading business.',
        'error'
      );
    } finally {
      setPurchasing(null);
    }
  };

  return (
    <aside
      data-testid="upgrades-panel"
      className="fixed top-16 right-4 bottom-4 z-30 flex w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <ArrowUpCircle className="h-5 w-5 text-emerald-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Business Upgrades</h2>
            <p className="text-[11px] text-slate-400">
              Current Tick Income: <span className="font-semibold text-emerald-300">${currentTickRev.toFixed(2)}/tick</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close upgrades panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {UPGRADE_TRACKS.map((track) => {
          const meta = def.upgradeTracks[track];
          const tier = game.upgrades[track] ?? 0;
          const maxed = tier >= MAX_TIER;
          const cost = getUpgradeCost(track, tier);
          const affordable = game.cash >= cost;

          const projectedRev = estimateTickRevenue(game, {
            ...game.upgrades,
            [track]: Math.min(MAX_TIER, tier + 1),
          });
          const revGain = Math.max(0, projectedRev - currentTickRev);

          return (
            <div
              key={track}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-white">{meta.label}</h3>
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                      Tier {tier}/{MAX_TIER}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {meta.description}
                  </p>
                </div>
              </div>

              {/* Progress bar */}
              <div className="mt-3 flex gap-1">
                {Array.from({ length: MAX_TIER }).map((_, idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full ${
                      idx < tier ? 'bg-emerald-400' : 'bg-slate-800'
                    }`}
                  />
                ))}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <div className="text-xs text-slate-300">
                  {maxed ? (
                    <span className="font-semibold text-emerald-400">Max Tier Reached</span>
                  ) : track === 'marketing' ? (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Zap className="h-3.5 w-3.5" />
                      +8 Rep now & +20% email payouts
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Zap className="h-3.5 w-3.5" />
                      +${revGain.toFixed(2)}/tick revenue boost
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  data-testid={`upgrade-btn-${track}`}
                  disabled={maxed || !affordable || purchasing !== null}
                  onClick={() => handleUpgrade(track)}
                  className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                >
                  {maxed
                    ? 'Maxed'
                    : purchasing === track
                      ? 'Upgrading…'
                      : `Upgrade ($${cost})`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
