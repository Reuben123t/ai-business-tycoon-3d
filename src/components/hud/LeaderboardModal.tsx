'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Crown, RefreshCw, Trophy, X } from 'lucide-react';
import type { GameState, LeaderboardEntry } from '@/lib/sim/types';

export interface LeaderboardModalProps {
  open: boolean;
  game: GameState;
  onClose: () => void;
  onLeaderboardLoaded?: (top: LeaderboardEntry | null) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export default function LeaderboardModal({
  open,
  game,
  onClose,
  onLeaderboardLoaded,
  onNotify,
}: LeaderboardModalProps) {
  const [handle, setHandle] = useState(game.playerHandle || 'Founder');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerRank, setPlayerRank] = useState<number | null>(null);

  useEffect(() => {
    setHandle(game.playerHandle || 'Founder');
  }, [game.playerHandle]);

  const fetchLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/leaderboard?limit=25', {
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        ok: boolean;
        entries?: LeaderboardEntry[];
        message?: string;
      };
      if (!res.ok || !data.ok || !data.entries) {
        setError(data.message ?? 'Could not load leaderboard.');
        return;
      }
      setEntries(data.entries);
      onLeaderboardLoaded?.(data.entries[0] ?? null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error loading leaderboard.'
      );
    } finally {
      setLoading(false);
    }
  }, [onLeaderboardLoaded]);

  useEffect(() => {
    if (open) {
      void fetchLeaderboard();
    }
  }, [open, fetchLeaderboard]);

  if (!open) return null;

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          handle: handle.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        entry?: LeaderboardEntry;
        leaderboard?: LeaderboardEntry[];
        message?: string;
      };
      if (!res.ok || !data.ok || !data.leaderboard) {
        setError(data.message ?? 'Could not submit score.');
        return;
      }
      setEntries(data.leaderboard);
      onLeaderboardLoaded?.(data.leaderboard[0] ?? null);
      if (data.entry) {
        setPlayerRank(data.entry.rank);
        onNotify(
          `Leaderboard updated! ${data.entry.handle} is ranked #${data.entry.rank}.`,
          'success'
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Network error submitting score.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="leaderboard-modal"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                Global Tycoon Leaderboard
              </h2>
              <p className="text-xs text-slate-400">
                No sign-up required • Compete for #1 Net Worth
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={fetchLeaderboard}
              disabled={loading}
              aria-label="Refresh leaderboard"
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close leaderboard"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Submit Score Form */}
        <form
          onSubmit={handleSubmitScore}
          className="flex flex-wrap items-end gap-3 border-b border-slate-800 bg-slate-950/40 px-5 py-3.5"
        >
          <div className="min-w-[200px] flex-1">
            <label
              htmlFor="leaderboard-handle-input"
              className="mb-1 block text-xs font-semibold text-slate-300"
            >
              Nickname / Handle (2–24 chars)
            </label>
            <input
              id="leaderboard-handle-input"
              data-testid="leaderboard-handle-input"
              type="text"
              maxLength={24}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="Enter handle..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2 text-xs">
            <span className="text-slate-400">Your Net Worth: </span>
            <span className="font-bold text-sky-300">
              ${game.netWorth.toFixed(2)}
            </span>
          </div>

          <button
            type="submit"
            data-testid="leaderboard-submit-btn"
            disabled={submitting}
            className="rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            {submitting ? 'Submitting…' : 'Submit Score'}
          </button>
        </form>

        {error && (
          <div className="border-b border-rose-500/30 bg-rose-500/10 px-5 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {playerRank !== null && (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-5 py-2 text-xs font-semibold text-amber-200">
            Score verified by server! Current Rank: #{playerRank}
          </div>
        )}

        {/* Ranked Table */}
        <div className="flex-1 overflow-y-auto p-5">
          <table
            data-testid="leaderboard-table"
            className="w-full border-collapse text-left text-xs"
          >
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Rank</th>
                <th className="py-2 pr-3">Founder</th>
                <th className="py-2 pr-3">Business</th>
                <th className="py-2 pr-3 text-right">Level</th>
                <th className="py-2 pr-3 text-right">Cash</th>
                <th className="py-2 text-right">Net Worth</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    {loading
                      ? 'Loading rankings…'
                      : 'No scores submitted yet. Claim #1 Champion right now!'}
                  </td>
                </tr>
              ) : (
                entries.map((entry) => {
                  const isChampion = entry.rank === 1;
                  const isCurrentGame = entry.gameId === game.id;
                  return (
                    <tr
                      key={entry.id}
                      data-testid={`leaderboard-row-rank-${entry.rank}`}
                      className={
                        isChampion
                          ? 'bg-amber-500/15 font-semibold text-amber-100'
                          : isCurrentGame
                            ? 'bg-sky-500/10 text-sky-100'
                            : 'text-slate-200 hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 pr-3">
                        {isChampion ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-slate-950">
                            <Crown className="h-3 w-3" />
                            #1 Champion
                          </span>
                        ) : (
                          <span className="font-bold text-slate-400">
                            #{entry.rank}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-bold">
                        {entry.handle}
                        {isCurrentGame && (
                          <span className="ml-1.5 rounded bg-sky-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            You
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{entry.businessName}</div>
                        <div className="text-[10px] uppercase text-slate-400">
                          {entry.businessType}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">
                        Lv. {entry.businessLevel}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-emerald-300">
                        ${entry.cash.toFixed(2)}
                      </td>
                      <td className="py-2.5 text-right font-extrabold tabular-nums text-white">
                        ${entry.netWorth.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
