'use client';

import React from 'react';
import {
  ArrowUpCircle,
  Cpu,
  Mail,
  Play,
  PlusCircle,
  TrendingUp,
  Trophy,
  Star,
} from 'lucide-react';
import { getBusinessDefinition } from '@/lib/sim/catalog';
import type { GameState, LeaderboardEntry, StationId } from '@/lib/sim/types';

export interface TopBarProps {
  game: GameState;
  unreadEmailsCount: number;
  activeStation: StationId | null;
  topLeader: LeaderboardEntry | null;
  runningTick: boolean;
  onRunTick: () => void;
  onSelectStation: (station: StationId) => void;
  onOpenNewGame: () => void;
}

function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function TopBar({
  game,
  unreadEmailsCount,
  activeStation,
  topLeader,
  runningTick,
  onRunTick,
  onSelectStation,
  onOpenNewGame,
}: TopBarProps) {
  const def = getBusinessDefinition(game.businessType);

  return (
    <header className="z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/90 px-4 py-2.5 backdrop-blur-md">
      {/* Left: Business Identity + Metrics */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2.5 pr-2">
          <div
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-sm font-black shadow-inner"
            style={{
              backgroundColor: `${def.themeColors.primary}22`,
              color: def.themeColors.primary,
            }}
          >
            {def.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="max-w-[180px] truncate text-sm font-bold text-white">
                {game.businessName}
              </span>
              <span
                data-testid="hud-level"
                className="rounded-md bg-sky-500/20 px-1.5 py-0.5 text-[11px] font-bold text-sky-300 ring-1 ring-sky-500/30"
              >
                Lv. {game.businessLevel}
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {def.name} • Tick #{game.tickCount}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Cash
            </div>
            <div
              data-testid="hud-cash"
              className="text-sm font-bold tabular-nums text-emerald-400"
            >
              {formatUsd(game.cash)}
            </div>
          </div>

          <div className="hidden rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1 sm:block">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Portfolio
            </div>
            <div className="text-sm font-bold tabular-nums text-purple-300">
              {formatUsd(game.portfolioValue)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Net Worth
            </div>
            <div
              data-testid="hud-net-worth"
              className="text-sm font-bold tabular-nums text-sky-300"
            >
              {formatUsd(game.netWorth)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Reputation
            </div>
            <div
              data-testid="hud-reputation"
              className="flex items-center gap-1 text-sm font-bold tabular-nums text-amber-300"
            >
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {game.reputation}/100
            </div>
          </div>
        </div>
      </div>

      {/* Right: Primary Tick + Workspace Nav */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          data-testid="run-tick-btn"
          disabled={runningTick}
          onClick={onRunTick}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {runningTick ? 'Running…' : 'Run Work Cycle (+Tick)'}
        </button>

        <button
          type="button"
          data-testid="nav-email"
          onClick={() => onSelectStation('email')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeStation === 'email'
              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <Mail className="h-3.5 w-3.5 text-sky-400" />
          Email
          {unreadEmailsCount > 0 && (
            <span className="rounded-full bg-sky-500 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-950">
              {unreadEmailsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="nav-upgrades"
          onClick={() => onSelectStation('upgrades')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeStation === 'upgrades'
              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-400" />
          Upgrades
        </button>

        <button
          type="button"
          data-testid="nav-investments"
          onClick={() => onSelectStation('investments')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeStation === 'investments'
              ? 'border-purple-400 bg-purple-500/20 text-purple-200'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5 text-purple-400" />
          Invest
        </button>

        <button
          type="button"
          data-testid="nav-automation"
          onClick={() => onSelectStation('automation')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeStation === 'automation'
              ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <Cpu className="h-3.5 w-3.5 text-cyan-400" />
          AI Auto
        </button>

        <button
          type="button"
          data-testid="nav-leaderboard"
          onClick={() => onSelectStation('leaderboard')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeStation === 'leaderboard'
              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
              : 'border-slate-800 bg-slate-900 text-slate-200 hover:border-slate-700 hover:bg-slate-800'
          }`}
        >
          <Trophy className="h-3.5 w-3.5 text-amber-400" />
          <span>Leaderboard</span>
          {topLeader && (
            <span className="hidden rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 xl:inline">
              #1 {topLeader.handle}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="nav-new-game"
          onClick={onOpenNewGame}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
        >
          <PlusCircle className="h-3.5 w-3.5 text-slate-400" />
          New Game
        </button>
      </div>
    </header>
  );
}
