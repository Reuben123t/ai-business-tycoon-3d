'use client';

import React, { useState } from 'react';
import {
  Building2,
  Code2,
  Cpu,
  GraduationCap,
  Landmark,
  LineChart,
  Sparkles,
  TrendingUp,
  X,
  DollarSign,
} from 'lucide-react';
import { listBusinessDefinitions } from '@/lib/sim/catalog';
import type { BusinessTypeId, EmailRecord, GameState } from '@/lib/sim/types';

export interface BusinessSelectorModalProps {
  open: boolean;
  canClose: boolean;
  onClose: () => void;
  onGameCreated: (game: GameState, emails: EmailRecord[]) => void;
}

const BUSINESS_ICONS: Record<BusinessTypeId, React.ReactNode> = {
  software: <Code2 className="h-5 w-5" />,
  finance: <LineChart className="h-5 w-5" />,
  investments: <TrendingUp className="h-5 w-5" />,
  bank: <Landmark className="h-5 w-5" />,
  college: <GraduationCap className="h-5 w-5" />,
  ai_lab: <Cpu className="h-5 w-5" />,
  custom: <Sparkles className="h-5 w-5" />,
};

export default function BusinessSelectorModal({
  open,
  canClose,
  onClose,
  onGameCreated,
}: BusinessSelectorModalProps) {
  const definitions = listBusinessDefinitions();
  const [selectedType, setSelectedType] = useState<BusinessTypeId>('software');
  const [playerHandle, setPlayerHandle] = useState('Founder');
  const [businessName, setBusinessName] = useState('');
  const [customFocus, setCustomFocus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const selectedDef =
    definitions.find((d) => d.id === selectedType) ?? definitions[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerHandle: playerHandle.trim() || 'Founder',
          businessType: selectedType,
          businessName: businessName.trim() || undefined,
          customFocus:
            selectedType === 'custom'
              ? customFocus.trim() || 'Venture Innovation'
              : undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        game?: GameState;
        emails?: EmailRecord[];
        message?: string;
      };
      if (!res.ok || !data.ok || !data.game || !data.emails) {
        setError(data.message ?? 'Unable to launch business.');
        return;
      }
      onGameCreated(data.game, data.emails);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error starting game.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="business-selector-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md overflow-y-auto"
    >
      <div className="relative my-auto w-full max-w-4xl rounded-2xl border border-slate-800 bg-slate-900/95 p-6 shadow-2xl">
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-400">
              <Building2 className="h-4 w-4" />
              AI Business Tycoon 3D
            </div>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Launch Your Venture
            </h1>
            <p className="mt-0.5 text-sm text-slate-400">
              Choose an industry, build in 3D, manage client emails, automate with AI, and climb the global leaderboard.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-emerald-300 shadow-lg shadow-emerald-500/5">
            <DollarSign className="h-5 w-5 text-emerald-400" />
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                Starting Capital
              </div>
              <div className="text-lg font-extrabold leading-none text-white">
                $1,000
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Select Business Type ({definitions.length} Industries)
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {definitions.map((def) => {
                const isSelected = selectedType === def.id;
                return (
                  <button
                    key={def.id}
                    type="button"
                    data-testid={`business-card-${def.id}`}
                    onClick={() => setSelectedType(def.id)}
                    className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400/50'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-800/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg"
                          style={{
                            backgroundColor: `${def.themeColors.primary}22`,
                            color: def.themeColors.primary,
                          }}
                        >
                          {BUSINESS_ICONS[def.id]}
                        </span>
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                          ${def.baseTickIncome}/tick
                        </span>
                      </div>
                      <div className="mt-2.5 text-sm font-bold text-white">
                        {def.name}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-400">
                        {def.tagline}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="handle-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Founder Nickname / Handle (Leaderboard)
              </label>
              <input
                id="handle-input"
                data-testid="handle-input"
                type="text"
                maxLength={24}
                value={playerHandle}
                onChange={(e) => setPlayerHandle(e.target.value)}
                placeholder="Founder"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="business-name-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Company Name (Optional)
              </label>
              <input
                id="business-name-input"
                data-testid="business-name-input"
                type="text"
                maxLength={48}
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder={selectedDef.name}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {selectedType === 'custom' && (
            <div>
              <label
                htmlFor="custom-focus-input"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Custom Venture Focus / Niche
              </label>
              <input
                id="custom-focus-input"
                data-testid="custom-focus-input"
                type="text"
                maxLength={64}
                value={customFocus}
                onChange={(e) => setCustomFocus(e.target.value)}
                placeholder="e.g., Autonomous Robotics Logistics"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-400">
              No sign-up required. Game state persists automatically.
            </div>
            <button
              type="submit"
              data-testid="start-business-btn"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Initializing HQ…' : `Start ${selectedDef.name} ($1,000)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
