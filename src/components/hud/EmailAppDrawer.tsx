'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Inbox,
  Mail,
  Send,
  Sparkles,
  X,
  AlertCircle,
  Bot,
} from 'lucide-react';
import type {
  AiProviderId,
  EmailActionOption,
  EmailRecord,
  GameState,
} from '@/lib/sim/types';

export interface ByokClientConfig {
  provider: AiProviderId;
  apiKey: string;
  baseUrl?: string;
  model?: string;
}

export interface EmailAppDrawerProps {
  open: boolean;
  game: GameState;
  emails: EmailRecord[];
  byokConfig: ByokClientConfig;
  onClose: () => void;
  onEmailsUpdated: (emails: EmailRecord[]) => void;
  onGameAndEmailUpdated: (game: GameState, email: EmailRecord, message: string) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

type EmailTab = 'inbox' | 'sent' | 'compose';

export default function EmailAppDrawer({
  open,
  game,
  emails,
  byokConfig,
  onClose,
  onEmailsUpdated,
  onGameAndEmailUpdated,
  onNotify,
}: EmailAppDrawerProps) {
  const [tab, setTab] = useState<EmailTab>('inbox');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  const [composeTo, setComposeTo] = useState('partners@enterprise-clients.example');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [sending, setSending] = useState(false);

  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<{
    message: string;
    fallbackAvailable?: boolean;
  } | null>(null);

  const inboxEmails = useMemo(
    () => emails.filter((e) => e.direction === 'inbound'),
    [emails]
  );
  const sentEmails = useMemo(
    () => emails.filter((e) => e.direction === 'outbound'),
    [emails]
  );

  const unreadCount = useMemo(
    () => inboxEmails.filter((e) => e.status === 'unread').length,
    [inboxEmails]
  );

  const activeList = tab === 'sent' ? sentEmails : inboxEmails;
  const selectedEmail =
    activeList.find((e) => e.id === selectedId) ?? activeList[0] ?? null;

  if (!open) return null;

  const handleSelectEmail = async (email: EmailRecord) => {
    setSelectedId(email.id);
    if (email.status === 'unread') {
      try {
        const res = await fetch(`/api/emails/${email.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ gameId: game.id, status: 'read' }),
        });
        const data = (await res.json()) as { ok: boolean; email?: EmailRecord };
        if (res.ok && data.ok && data.email) {
          onEmailsUpdated(
            emails.map((item) => (item.id === data.email!.id ? data.email! : item))
          );
        }
      } catch {
        // Non-fatal read marking failure
      }
    }
  };

  const handleAction = async (email: EmailRecord, option: EmailActionOption) => {
    setActingId(option.id);
    try {
      const res = await fetch(`/api/emails/${email.id}/act`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: game.id, actionId: option.id }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        email?: EmailRecord;
        game?: GameState;
        appliedAction?: EmailActionOption;
        message?: string;
      };
      if (!res.ok || !data.ok || !data.email || !data.game) {
        onNotify(data.message ?? 'Could not execute email action.', 'error');
        return;
      }
      const deltaText =
        data.appliedAction && data.appliedAction.cashDelta >= 0
          ? `+$${data.appliedAction.cashDelta.toFixed(2)}`
          : data.appliedAction
            ? `-$${Math.abs(data.appliedAction.cashDelta).toFixed(2)}`
            : '';
      onGameAndEmailUpdated(
        data.game,
        data.email,
        `${option.summary} (${deltaText})`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Network error executing email action.',
        'error'
      );
    } finally {
      setActingId(null);
    }
  };

  const handleSendCompose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()) {
      onNotify('Please complete recipient, subject, and message body.', 'error');
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          recipient: composeTo.trim(),
          subject: composeSubject.trim(),
          body: composeBody.trim(),
          triggerReply: true,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        email?: EmailRecord;
        replyEmail?: EmailRecord | null;
        message?: string;
      };
      if (!res.ok || !data.ok || !data.email) {
        onNotify(data.message ?? 'Failed to send email.', 'error');
        return;
      }
      const added = [data.replyEmail, data.email].filter(Boolean) as EmailRecord[];
      onEmailsUpdated([...added, ...emails]);
      setComposeSubject('');
      setComposeBody('');
      setTab('inbox');
      if (data.replyEmail) {
        setSelectedId(data.replyEmail.id);
      }
      onNotify('Email sent — partner reply arrived in your Inbox!', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Network error sending email.',
        'error'
      );
    } finally {
      setSending(false);
    }
  };

  const handleGenerateAiEmail = async (allowFallback: boolean) => {
    setGeneratingAi(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/generate-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: game.id,
          businessType: game.businessType,
          businessName: game.businessName,
          businessLevel: game.businessLevel,
          cash: game.cash,
          reputation: game.reputation,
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
        email?: EmailRecord;
        message?: string;
        fallbackAvailable?: boolean;
      };
      if (!res.ok || !data.ok || !data.email) {
        setAiError({
          message: data.message ?? 'Could not generate AI email.',
          fallbackAvailable: data.fallbackAvailable,
        });
        return;
      }
      onEmailsUpdated([data.email, ...emails]);
      setTab('inbox');
      setSelectedId(data.email.id);
      onNotify(
        data.mode === 'ai'
          ? 'Generated new AI business event email!'
          : 'Generated simulated business event email!',
        'success'
      );
    } catch (err) {
      setAiError({
        message: err instanceof Error ? err.message : 'Network error generating email.',
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  return (
    <aside
      data-testid="email-drawer"
      className="fixed top-16 right-4 bottom-4 z-30 flex w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/95 shadow-2xl backdrop-blur-xl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-950/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <Mail className="h-5 w-5 text-sky-400" />
          <div>
            <h2 className="text-sm font-bold text-white">Tycoon Mail Client</h2>
            <p className="text-[11px] text-slate-400">
              Client contracts, crises & AI-driven opportunities
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="ai-generate-email-btn"
            disabled={generatingAi}
            onClick={() => handleGenerateAiEmail(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-60"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {generatingAi ? 'Generating…' : 'Generate AI Email'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-800 bg-slate-950/40 px-4 py-2">
        <button
          type="button"
          data-testid="email-tab-inbox"
          onClick={() => setTab('inbox')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'inbox'
              ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Inbox className="h-3.5 w-3.5" />
          Inbox ({inboxEmails.length})
          {unreadCount > 0 && (
            <span className="rounded-full bg-sky-500 px-1.5 text-[10px] font-bold text-slate-950">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="email-tab-sent"
          onClick={() => setTab('sent')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'sent'
              ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          <Send className="h-3.5 w-3.5" />
          Sent ({sentEmails.length})
        </button>

        <button
          type="button"
          data-testid="email-tab-compose"
          onClick={() => setTab('compose')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            tab === 'compose'
              ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40'
              : 'text-slate-400 hover:bg-slate-800 hover:text-white'
          }`}
        >
          Compose
        </button>
      </div>

      {/* Inline AI Email Error / Fallback Prompt */}
      {aiError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>{aiError.message}</span>
          </div>
          {aiError.fallbackAvailable && (
            <button
              type="button"
              onClick={() => handleGenerateAiEmail(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-300"
            >
              <Bot className="h-3.5 w-3.5" />
              Use Simulated Event
            </button>
          )}
        </div>
      )}

      {/* Body */}
      {tab === 'compose' ? (
        <form onSubmit={handleSendCompose} className="flex-1 space-y-3 overflow-y-auto p-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Recipient
            </label>
            <input
              data-testid="compose-to"
              type="text"
              value={composeTo}
              onChange={(e) => setComposeTo(e.target.value)}
              placeholder="client@partner.example"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Subject
            </label>
            <input
              data-testid="compose-subject"
              type="text"
              value={composeSubject}
              onChange={(e) => setComposeSubject(e.target.value)}
              placeholder="Enterprise Partnership Proposal"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Message Body
            </label>
            <textarea
              data-testid="compose-body"
              rows={6}
              value={composeBody}
              onChange={(e) => setComposeBody(e.target.value)}
              placeholder="Pitch your services or follow up on a commercial opportunity..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-400">
              Sending an outbound pitch triggers a contextual partner reply.
            </span>
            <button
              type="submit"
              data-testid="send-email-btn"
              disabled={sending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              {sending ? 'Sending…' : 'Send Email'}
            </button>
          </div>
        </form>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
          {/* Email List */}
          <div className="max-h-60 overflow-y-auto border-b border-slate-800 md:col-span-5 md:max-h-none md:border-r md:border-b-0">
            {activeList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No emails in this folder yet.
              </div>
            ) : (
              activeList.map((email) => {
                const isSelected = selectedEmail?.id === email.id;
                const isUnread = email.status === 'unread';
                return (
                  <button
                    key={email.id}
                    type="button"
                    data-testid={`email-list-item-${email.id}`}
                    onClick={() => handleSelectEmail(email)}
                    className={`w-full border-b border-slate-800/70 p-3 text-left transition ${
                      isSelected
                        ? 'bg-sky-500/15'
                        : 'hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-xs ${
                          isUnread ? 'font-bold text-white' : 'font-medium text-slate-300'
                        }`}
                      >
                        {tab === 'sent' ? `To: ${email.recipient}` : email.sender}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                          email.status === 'acted'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : isUnread
                              ? 'bg-sky-500/25 text-sky-300'
                              : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {email.status}
                      </span>
                    </div>
                    <div
                      className={`mt-1 truncate text-xs ${
                        isUnread ? 'font-semibold text-sky-200' : 'text-slate-300'
                      }`}
                    >
                      {email.subject}
                    </div>
                    <div className="mt-1 truncate text-[11px] text-slate-500">
                      {email.body}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Email Reader */}
          <div className="flex min-h-0 flex-col overflow-y-auto p-4 md:col-span-7">
            {selectedEmail ? (
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                      {selectedEmail.category}
                    </span>
                    {selectedEmail.aiGenerated && (
                      <span className="rounded bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                        AI Generated
                      </span>
                    )}
                    <span className="ml-auto text-[11px] text-slate-500">
                      {new Date(selectedEmail.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-white">
                    {selectedEmail.subject}
                  </h3>
                  <div className="mt-1 text-xs text-slate-400">
                    From: <span className="text-slate-200">{selectedEmail.sender}</span>
                    <br />
                    To: <span className="text-slate-200">{selectedEmail.recipient}</span>
                  </div>
                </div>

                <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
                  {selectedEmail.body}
                </p>

                {selectedEmail.direction === 'inbound' &&
                  selectedEmail.actionOptions.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                        Executive Decision Options
                      </div>
                      {selectedEmail.status === 'acted' ? (
                        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          Decision executed: {selectedEmail.chosenAction}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2">
                          {selectedEmail.actionOptions.map((opt) => {
                            const unaffordable =
                              opt.cashDelta < 0 &&
                              opt.requiresFunds === true &&
                              game.cash + opt.cashDelta < 0;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid="email-action-btn"
                                disabled={actingId !== null || unaffordable}
                                onClick={() => handleAction(selectedEmail, opt)}
                                className="flex flex-col rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-left transition hover:border-sky-400 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-white">
                                    {opt.label}
                                  </span>
                                  {unaffordable && (
                                    <span className="text-[10px] font-semibold text-rose-400">
                                      Insufficient Cash
                                    </span>
                                  )}
                                </div>
                                <span className="mt-0.5 text-[11px] text-slate-400">
                                  {opt.summary}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
              </div>
            ) : (
              <div className="flex flex-1 items-center justify-center text-xs text-slate-500">
                Select an email to read and act.
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
