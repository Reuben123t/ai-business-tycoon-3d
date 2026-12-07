'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Cpu,
  KeyRound,
  Play,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { ByokClientConfig } from './EmailAppDrawer';
import type {
  AiProviderId,
  AutomationPolicy,
  EmailRecord,
  GameState,
} from '@/lib/sim/types';

export interface AiAutomationPanelProps {
  open: boolean;
  game: GameState;
  unreadEmailsCount: number;
  byokConfig: ByokClientConfig;
  policy: AutomationPolicy;
  autopilotEnabled: boolean;
  onChangeByokConfig: (next: ByokClientConfig) => void;
  onClearByokKey: () => void;
  onChangePolicy: (policy: AutomationPolicy) => void;
  onToggleAutopilot: (enabled: boolean) => void;
  onClose: () => void;
  onAutomationApplied: (
    game: GameState,
    emails: EmailRecord[],
    summary: string
  ) => void;
}

export default function AiAutomationPanel({
  open,
  game,
  unreadEmailsCount,
  byokConfig,
  policy,
  autopilotEnabled,
  onChangeByokConfig,
  onClearByokKey,
  onChangePolicy,
  onToggleAutopilot,
  onClose,
  onAutomationApplied,
}: AiAutomationPanelProps) {
  const [running, setRunning] = useState<'ai' | 'fallback' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const runAutomation = async (allowFallback: boolean) => {
    setRunning(allowFallback ? 'fallback' : 'ai');
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch('/api/ai/automate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          businessType: game.businessType,
          businessName: game.businessName,
          cash: game.cash,
          reputation: game.reputation,
          unreadEmails: [],
          policy,
          provider: byokConfig.provider,
          apiKey: byokConfig.apiKey.trim() || undefined,
          baseUrl: byokConfig.baseUrl?.trim() || undefined,
          model: byokConfig.model?.trim() || undefined,
          allowFallback,
        }),
      });

      const data = (await res.json()) as {
        ok: boolean;
        mode?: 'ai' | 'fallback';
        provider?: string;
        workActionResult?: string;
        game?: GameState;
        emails?: EmailRecord[];
        message?: string;
      };

      if (!res.ok || !data.ok || !data.game || !data.emails) {
        setErrorMsg(
          data.message ??
            'AI automation failed. Verify your API key or run the built-in simulation fallback.'
        );
        return;
      }

      const msg =
        data.workActionResult ??
        `Automation (${data.mode ?? 'ai'}) completed successfully.`;
      setStatusMsg(msg);
      onAutomationApplied(data.game, data.emails, msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Network error running automation.'
      );
    } finally {
      setRunning(null);
    }
  };

  return (
    <aside
      data-testid="automation-panel"
      className="fixed top-16 right-4 bottom-4 z-30 flex w-[calc(100%-2rem)] max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl backdrop-blur-xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-cyan-400" />
          <div>
            <h2 className="text-sm font-bold text-white">
              AI Automation Console (BYOK)
            </h2>
            <p className="text-[11px] text-slate-400">
              Pending inbox decisions: {unreadEmailsCount} • Keys stay in browser{' '}
              <code>localStorage</code> only
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close automation panel"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* BYOK Provider Config */}
        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
              <KeyRound className="h-3.5 w-3.5" />
              Player AI API Configuration
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Never stored in DB
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ai-provider-select"
                className="mb-1 block text-xs font-semibold text-slate-300"
              >
                AI Provider
              </label>
              <select
                id="ai-provider-select"
                data-testid="ai-provider-select"
                value={byokConfig.provider}
                onChange={(e) =>
                  onChangeByokConfig({
                    ...byokConfig,
                    provider: e.target.value as AiProviderId,
                  })
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="openai">OpenAI (gpt-4o-mini)</option>
                <option value="gemini">Google Gemini (gemini-2.5-flash)</option>
                <option value="anthropic">Anthropic (claude-3-5-haiku)</option>
                <option value="openai-compatible">OpenAI-Compatible Endpoint</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ai-policy-select"
                className="mb-1 block text-xs font-semibold text-slate-300"
              >
                Automation Policy
              </label>
              <select
                id="ai-policy-select"
                data-testid="ai-policy-select"
                value={policy}
                onChange={(e) =>
                  onChangePolicy(e.target.value as AutomationPolicy)
                }
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              >
                <option value="balanced">Balanced (Cash + Reputation)</option>
                <option value="growth">Growth (Upgrades + Equities)</option>
                <option value="conservative">Conservative (Cash + Bonds)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ai-key-input"
              className="mb-1 block text-xs font-semibold text-slate-300"
            >
              Your AI API Key
            </label>
            <div className="flex gap-2">
              <input
                id="ai-key-input"
                data-testid="ai-key-input"
                type="password"
                autoComplete="off"
                value={byokConfig.apiKey}
                onChange={(e) =>
                  onChangeByokConfig({ ...byokConfig, apiKey: e.target.value })
                }
                placeholder="Paste your OpenAI, Gemini, or Anthropic API key..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                data-testid="ai-clear-key-btn"
                onClick={onClearByokKey}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Key
              </button>
            </div>
          </div>

          {byokConfig.provider === 'openai-compatible' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Custom Base URL (HTTPS)
                </label>
                <input
                  type="url"
                  value={byokConfig.baseUrl ?? ''}
                  onChange={(e) =>
                    onChangeByokConfig({ ...byokConfig, baseUrl: e.target.value })
                  }
                  placeholder="https://api.together.xyz/v1"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Model Name
                </label>
                <input
                  type="text"
                  value={byokConfig.model ?? ''}
                  onChange={(e) =>
                    onChangeByokConfig({ ...byokConfig, model: e.target.value })
                  }
                  placeholder="meta-llama/Llama-3.3-70B-Instruct-Turbo"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* Auto-pilot toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5">
            <div>
              <div className="text-xs font-semibold text-white">
                Auto-Pilot Interval (every 15s)
              </div>
              <div className="text-[11px] text-slate-400">
                Automatically triages inbox emails and advances business cycles using your selected mode.
              </div>
            </div>
            <input
              type="checkbox"
              data-testid="ai-autopilot-toggle"
              checked={autopilotEnabled}
              onChange={(e) => onToggleAutopilot(e.target.checked)}
              className="h-4 w-4 accent-cyan-400"
            />
          </label>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="ai-run-btn"
              disabled={running !== null}
              onClick={() => runAutomation(false)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {running === 'ai' ? 'Running AI Agent…' : 'Run AI Automation'}
            </button>

            <button
              type="button"
              data-testid="ai-fallback-btn"
              disabled={running !== null}
              onClick={() => runAutomation(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-60"
            >
              <Bot className="h-3.5 w-3.5 text-emerald-400" />
              {running === 'fallback'
                ? 'Simulating…'
                : 'Run Built-in Simulation Fallback'}
            </button>
          </div>

          {errorMsg && (
            <div
              data-testid="ai-error-banner"
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && !errorMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              {statusMsg}
            </div>
          )}
        </section>

        {/* Automation Activity Log */}
        <section className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Automation Activity Log
          </h3>
          <div data-testid="ai-log-list" className="space-y-2">
            {game.automationLog.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                No automation cycles executed yet. Run AI Automation or the Built-in Rule Engine above.
              </div>
            ) : (
              game.automationLog.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        entry.mode === 'ai'
                          ? 'bg-cyan-500/20 text-cyan-300'
                          : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {entry.mode === 'ai'
                        ? `AI • ${entry.provider ?? 'BYOK'}`
                        : 'Rule Engine'}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(entry.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-slate-200">{entry.summary}</p>
                  {entry.actionsTaken.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-400">
                      {entry.actionsTaken.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
