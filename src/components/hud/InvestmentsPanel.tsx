'use client';

import React, { useState } from 'react';
import { TrendingUp, X } from 'lucide-react';
import { listInstruments } from '@/lib/sim/investments';
import type { GameState, InstrumentId } from '@/lib/sim/types';

export interface InvestmentsPanelProps {
  open: boolean;
  game: GameState;
  onClose: () => void;
  onGameUpdated: (game: GameState, message: string) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export default function InvestmentsPanel({
  open,
  game,
  onClose,
  onGameUpdated,
  onNotify,
}: InvestmentsPanelProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const instruments = listInstruments();

  if (!open) return null;

  const handleTrade = async (
    action: 'buy_asset' | 'sell_asset',
    instrumentId: InstrumentId,
    shares: number
  ) => {
    const key = `${action}:${instrumentId}:${shares}`;
    setBusyKey(key);
    try {
      const res = await fetch(`/api/game/${game.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, instrumentId, shares }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        game?: GameState;
        summary?: { shares: number; totalAmount: number };
        message?: string;
      };
      if (!res.ok || !data.ok || !data.game) {
        onNotify(data.message ?? 'Trade could not be completed.', 'error');
        return;
      }
      const verb = action === 'buy_asset' ? 'Bought' : 'Sold';
      onGameUpdated(
        data.game,
        `${verb} ${shares} share(s) of ${instrumentId} ($${data.summary?.totalAmount?.toFixed(2) ?? ''})`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Network error executing trade.',
        'error'
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <aside
      data-testid="investments-panel"
      className="fixed top-16 right-4 bottom-4 z-30 flex w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-purple-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Financial Markets & Portfolio</h2>
            <p className="text-[11px] text-slate-400">
              Available Cash:{' '}
              <span className="font-semibold text-emerald-300">
                ${game.cash.toFixed(2)}
              </span>{' '}
              • Portfolio:{' '}
              <span className="font-semibold text-purple-300">
                ${game.portfolioValue.toFixed(2)}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close investments panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {instruments.map((inst) => {
          const price = game.marketPrices[inst.id] ?? inst.initialPrice;
          const pos = game.portfolio[inst.id];
          const heldShares = pos?.shares ?? 0;
          const avgCost = pos?.avgCost ?? 0;
          const pnl = heldShares > 0 ? (price - avgCost) * heldShares : 0;
          const priceDeltaPct = ((price - inst.initialPrice) / inst.initialPrice) * 100;

          return (
            <div
              key={inst.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-purple-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-300">
                      {inst.ticker}
                    </span>
                    <h3 className="text-sm font-bold text-white">{inst.name}</h3>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        inst.riskLabel === 'High'
                          ? 'bg-rose-500/15 text-rose-300'
                          : inst.riskLabel === 'Moderate'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {inst.riskLabel} Risk
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{inst.description}</p>
                </div>

                <div className="text-right">
                  <div className="text-base font-extrabold tabular-nums text-white">
                    ${price.toFixed(2)}
                  </div>
                  <div
                    className={`text-[11px] font-semibold tabular-nums ${
                      priceDeltaPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {priceDeltaPct >= 0 ? '+' : ''}
                    {priceDeltaPct.toFixed(2)}% vs IPO
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <div className="text-xs text-slate-300">
                  Held: <span className="font-bold text-white">{heldShares}</span>
                  {heldShares > 0 && (
                    <>
                      {' '}
                      • Avg: <span className="text-slate-200">${avgCost.toFixed(2)}</span>{' '}
                      • P/L:{' '}
                      <span
                        className={
                          pnl >= 0 ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'
                        }
                      >
                        {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`buy-1-${inst.id}`}
                    disabled={busyKey !== null || game.cash < price}
                    onClick={() => handleTrade('buy_asset', inst.id, 1)}
                    className="rounded-lg bg-purple-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-purple-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    Buy 1
                  </button>
                  <button
                    type="button"
                    data-testid={`buy-5-${inst.id}`}
                    disabled={busyKey !== null || game.cash < price * 5}
                    onClick={() => handleTrade('buy_asset', inst.id, 5)}
                    className="rounded-lg border border-purple-500/40 bg-purple-500/15 px-2.5 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Buy 5
                  </button>
                  <button
                    type="button"
                    data-testid={`sell-1-${inst.id}`}
                    disabled={busyKey !== null || heldShares < 1}
                    onClick={() => handleTrade('sell_asset', inst.id, 1)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sell 1
                  </button>
                  <button
                    type="button"
                    data-testid={`sell-all-${inst.id}`}
                    disabled={busyKey !== null || heldShares < 1}
                    onClick={() => handleTrade('sell_asset', inst.id, heldShares)}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sell All
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
