'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import AiAutomationPanel from './hud/AiAutomationPanel';
import BusinessSelectorModal from './hud/BusinessSelectorModal';
import EmailAppDrawer, { type ByokClientConfig } from './hud/EmailAppDrawer';
import InvestmentsPanel from './hud/InvestmentsPanel';
import LeaderboardModal from './hud/LeaderboardModal';
import TopBar from './hud/TopBar';
import UpgradesPanel from './hud/UpgradesPanel';
import type {
  AutomationPolicy,
  EmailRecord,
  GameState,
  LeaderboardEntry,
  StationId,
  TickSummary,
} from '@/lib/sim/types';

const BusinessScene3D = dynamic(() => import('./three/BusinessScene3D'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-slate-400">
      Initializing 3D Business Headquarters…
    </div>
  ),
});

const ACTIVE_GAME_STORAGE_KEY = 'ai_biz_active_game_id';
const BYOK_STORAGE_KEY = 'ai_biz_byok_config';

const DEFAULT_BYOK_CONFIG: ByokClientConfig = {
  provider: 'openai',
  apiKey: '',
  baseUrl: '',
  model: '',
};

function readStoredByokConfig(): ByokClientConfig {
  if (typeof window === 'undefined') return DEFAULT_BYOK_CONFIG;
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return DEFAULT_BYOK_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ByokClientConfig>;
    const provider =
      parsed.provider === 'openai' ||
      parsed.provider === 'gemini' ||
      parsed.provider === 'anthropic' ||
      parsed.provider === 'openai-compatible'
        ? parsed.provider
        : 'openai';
    return {
      provider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
    };
  } catch {
    return DEFAULT_BYOK_CONFIG;
  }
}

export default function GameShell() {
  const [booting, setBooting] = useState(true);
  const [game, setGame] = useState<GameState | null>(null);
  const [emails, setEmails] = useState<EmailRecord[]>([]);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [activeStation, setActiveStation] = useState<StationId | null>(null);
  const [runningTick, setRunningTick] = useState(false);

  const [byokConfig, setByokConfig] = useState<ByokClientConfig>(DEFAULT_BYOK_CONFIG);
  const [policy, setPolicy] = useState<AutomationPolicy>('balanced');
  const [autopilotEnabled, setAutopilotEnabled] = useState(false);
  const [topLeader, setTopLeader] = useState<LeaderboardEntry | null>(null);

  const [toast, setToast] = useState<{
    id: number;
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), message, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4000);
    },
    []
  );

  // Boot: restore BYOK config + active game from localStorage
  useEffect(() => {
    setByokConfig(readStoredByokConfig());

    let cancelled = false;
    async function boot() {
      try {
        const storedId = window.localStorage.getItem(ACTIVE_GAME_STORAGE_KEY);
        if (storedId) {
          const res = await fetch(`/api/game/${encodeURIComponent(storedId)}`, {
            cache: 'no-store',
          });
          if (res.ok) {
            const data = (await res.json()) as {
              ok: boolean;
              game?: GameState;
              emails?: EmailRecord[];
            };
            if (!cancelled && data.ok && data.game) {
              setGame(data.game);
              setEmails(data.emails ?? []);
              setSelectorOpen(false);
              setBooting(false);
              return;
            }
          }
          window.localStorage.removeItem(ACTIVE_GAME_STORAGE_KEY);
        }
      } catch {
        // Ignore and open selector modal
      }
      if (!cancelled) {
        setSelectorOpen(true);
        setBooting(false);
      }
    }

    async function loadTopLeader() {
      try {
        const res = await fetch('/api/leaderboard?limit=1', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            ok: boolean;
            entries?: LeaderboardEntry[];
          };
          if (!cancelled && data.ok && data.entries && data.entries[0]) {
            setTopLeader(data.entries[0]);
          }
        }
      } catch {
        // Non-fatal
      }
    }

    void boot();
    void loadTopLeader();

    return () => {
      cancelled = true;
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleChangeByokConfig = useCallback((next: ByokClientConfig) => {
    setByokConfig(next);
    try {
      window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleClearByokKey = useCallback(() => {
    const cleared: ByokClientConfig = {
      ...byokConfig,
      apiKey: '',
    };
    handleChangeByokConfig(cleared);
    notify('Cleared saved API key from browser storage.', 'info');
  }, [byokConfig, handleChangeByokConfig, notify]);

  const handleGameCreated = useCallback(
    (createdGame: GameState, starterEmails: EmailRecord[]) => {
      setGame(createdGame);
      setEmails(starterEmails);
      setSelectorOpen(false);
      setActiveStation(null);
      setAutopilotEnabled(false);
      try {
        window.localStorage.setItem(ACTIVE_GAME_STORAGE_KEY, createdGame.id);
      } catch {
        // Ignore
      }
      notify(
        `Launched ${createdGame.businessName} with $1,000.00 starting capital!`,
        'success'
      );
    },
    [notify]
  );

  const handleRunTick = useCallback(async () => {
    if (!game || runningTick) return;
    setRunningTick(true);
    try {
      const res = await fetch(`/api/game/${game.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'tick' }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        game?: GameState;
        summary?: TickSummary;
        message?: string;
      };
      if (!res.ok || !data.ok || !data.game) {
        notify(data.message ?? 'Could not run work cycle.', 'error');
        return;
      }
      setGame(data.game);
      if (data.summary) {
        notify(
          `Cycle #${data.summary.tickCount}: +$${data.summary.revenueEarned.toFixed(2)} revenue` +
            (data.summary.dividendsEarned > 0
              ? ` & +$${data.summary.dividendsEarned.toFixed(2)} dividends`
              : ''),
          'success'
        );
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Network error running work cycle.',
        'error'
      );
    } finally {
      setRunningTick(false);
    }
  }, [game, runningTick, notify]);

  // Optional auto-pilot background interval
  useEffect(() => {
    if (!autopilotEnabled || !game) return;
    const interval = window.setInterval(async () => {
      try {
        const hasKey = Boolean(byokConfig.apiKey.trim());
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
            allowFallback: !hasKey,
          }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          game?: GameState;
          emails?: EmailRecord[];
          workActionResult?: string;
          message?: string;
        };
        if (!res.ok || !data.ok || !data.game || !data.emails) {
          setAutopilotEnabled(false);
          notify(data.message ?? 'Auto-pilot paused due to AI error.', 'error');
          return;
        }
        setGame(data.game);
        setEmails(data.emails);
        if (data.workActionResult) {
          notify(`Auto-Pilot: ${data.workActionResult}`, 'info');
        }
      } catch {
        setAutopilotEnabled(false);
      }
    }, 15000);

    return () => window.clearInterval(interval);
  }, [autopilotEnabled, game, byokConfig, policy, notify]);

  const unreadEmailsCount = useMemo(
    () =>
      emails.filter((e) => e.direction === 'inbound' && e.status === 'unread')
        .length,
    [emails]
  );

  const handleSelectStation = useCallback((station: StationId) => {
    setActiveStation((prev) => (prev === station ? null : station));
  }, []);

  if (booting) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading AI Business Tycoon 3D…
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {game && (
        <TopBar
          game={game}
          unreadEmailsCount={unreadEmailsCount}
          activeStation={activeStation}
          topLeader={topLeader}
          runningTick={runningTick}
          onRunTick={handleRunTick}
          onSelectStation={handleSelectStation}
          onOpenNewGame={() => setSelectorOpen(true)}
        />
      )}

      <main className="relative min-h-0 flex-1">
        {game ? (
          <BusinessScene3D
            businessType={game.businessType}
            businessName={game.businessName}
            customFocus={game.customFocus}
            businessLevel={game.businessLevel}
            cash={game.cash}
            reputation={game.reputation}
            upgrades={game.upgrades}
            activeStation={activeStation}
            unreadEmailsCount={unreadEmailsCount}
            onSelectStation={handleSelectStation}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-slate-400">
            Select a business type to enter your 3D headquarters.
          </div>
        )}

        {/* Live Toast Notification */}
        {toast && (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-none fixed bottom-20 left-4 z-40 max-w-sm rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md ${
              toast.tone === 'error'
                ? 'border-rose-500/40 bg-rose-950/90 text-rose-200'
                : toast.tone === 'success'
                  ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-200'
                  : 'border-sky-500/40 bg-slate-900/95 text-sky-200'
            }`}
          >
            {toast.message}
          </div>
        )}

        {/* Integrated Workspace Drawers & Modals */}
        {game && (
          <>
            <EmailAppDrawer
              open={activeStation === 'email'}
              game={game}
              emails={emails}
              byokConfig={byokConfig}
              onClose={() => setActiveStation(null)}
              onEmailsUpdated={(next) => setEmails(next)}
              onGameAndEmailUpdated={(nextGame, updatedEmail, msg) => {
                setGame(nextGame);
                setEmails((prev) =>
                  prev.map((item) =>
                    item.id === updatedEmail.id ? updatedEmail : item
                  )
                );
                notify(msg, 'success');
              }}
              onNotify={notify}
            />

            <UpgradesPanel
              open={activeStation === 'upgrades'}
              game={game}
              onClose={() => setActiveStation(null)}
              onGameUpdated={(nextGame, msg) => {
                setGame(nextGame);
                notify(msg, 'success');
              }}
              onNotify={notify}
            />

            <InvestmentsPanel
              open={activeStation === 'investments'}
              game={game}
              onClose={() => setActiveStation(null)}
              onGameUpdated={(nextGame, msg) => {
                setGame(nextGame);
                notify(msg, 'success');
              }}
              onNotify={notify}
            />

            <AiAutomationPanel
              open={activeStation === 'automation'}
              game={game}
              unreadEmailsCount={unreadEmailsCount}
              byokConfig={byokConfig}
              policy={policy}
              autopilotEnabled={autopilotEnabled}
              onChangeByokConfig={handleChangeByokConfig}
              onClearByokKey={handleClearByokKey}
              onChangePolicy={setPolicy}
              onToggleAutopilot={setAutopilotEnabled}
              onClose={() => setActiveStation(null)}
              onAutomationApplied={(nextGame, nextEmails, summary) => {
                setGame(nextGame);
                setEmails(nextEmails);
                notify(summary, 'success');
              }}
            />

            <LeaderboardModal
              open={activeStation === 'leaderboard'}
              game={game}
              onClose={() => setActiveStation(null)}
              onLeaderboardLoaded={setTopLeader}
              onNotify={notify}
            />
          </>
        )}
      </main>

      <BusinessSelectorModal
        open={selectorOpen}
        canClose={Boolean(game)}
        onClose={() => setSelectorOpen(false)}
        onGameCreated={handleGameCreated}
      />
    </div>
  );
}
