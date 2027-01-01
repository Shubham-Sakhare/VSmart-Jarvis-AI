import { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  FileEdit,
  Inbox,
  Loader2,
  LogOut,
  Mail,
  PenSquare,
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  createGmailDraft,
  getGmailMessageDetail,
  GmailAuthExpiredError,
  isValidRecipientEmail,
  listGmailMessages,
  sendGmailMessage,
  type ComposeEmailPayload,
  type GmailMessageDetail,
  type GmailMessageSummary,
} from '../services/gmailClient.ts';

interface GmailViewProps {
  user: User | null;
  accessToken: string | null;
  needsAuth: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isAiStreaming: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onTokenExpired: () => void;
  onAskAiWithEmailContext: (prompt: string) => void;
}

function extractEmailAddress(fromHeader: string): string {
  const angle = fromHeader.match(/<([^>]+)>/);
  if (angle?.[1]) return angle[1].trim();
  return fromHeader.trim();
}

function formatShortDate(rawDate: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate.slice(0, 16);
  return parsed.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function GmailView({
  user,
  accessToken,
  needsAuth,
  isSigningIn,
  authError,
  isAiStreaming,
  onSignIn,
  onSignOut,
  onTokenExpired,
  onAskAiWithEmailContext,
}: GmailViewProps) {
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<GmailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [mode, setMode] = useState<'read' | 'compose'>('read');
  const [draftTo, setDraftTo] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');

  // Mandatory explicit confirmation state before sending or creating drafts
  const [pendingAction, setPendingAction] = useState<{
    kind: 'send' | 'draft';
    payload: ComposeEmailPayload;
  } | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const flashSuccess = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => {
      setSuccessNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const loadInbox = useCallback(
    async (queryText = '') => {
      if (!accessToken) return;
      setLoadingList(true);
      setErrorMsg(null);
      try {
        const list = await listGmailMessages(accessToken, { query: queryText, maxResults: 18 });
        setMessages(list);
      } catch (err) {
        if (err instanceof GmailAuthExpiredError) {
          onTokenExpired();
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to load Gmail inbox.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [accessToken, onTokenExpired]
  );

  useEffect(() => {
    if (accessToken && !needsAuth) {
      void loadInbox();
    } else {
      setMessages([]);
      setSelectedId(null);
      setSelectedDetail(null);
    }
  }, [accessToken, needsAuth, loadInbox]);

  const handleOpenMessage = async (msgId: string) => {
    if (!accessToken) return;
    setSelectedId(msgId);
    setMode('read');
    setLoadingDetail(true);
    setErrorMsg(null);
    try {
      const detail = await getGmailMessageDetail(accessToken, msgId);
      setSelectedDetail(detail);
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        onTokenExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to read email.');
      }
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadInbox(searchQuery);
  };

  const handleStartCompose = () => {
    setMode('compose');
    setDraftTo('');
    setDraftSubject('');
    setDraftBody('');
    setErrorMsg(null);
  };

  const handleStartReply = (detail: GmailMessageDetail) => {
    setMode('compose');
    setDraftTo(extractEmailAddress(detail.from));
    setDraftSubject(
      detail.subject.toLowerCase().startsWith('re:') ? detail.subject : `Re: ${detail.subject}`
    );
    setDraftBody('');
    setErrorMsg(null);
  };

  const handleRequestMutation = (kind: 'send' | 'draft') => {
    setErrorMsg(null);
    const to = draftTo.trim();
    const subject = draftSubject.trim() || '(No Subject)';
    const body = draftBody.trim();

    if (!isValidRecipientEmail(to)) {
      setErrorMsg('कृपया सही ईमेल पता दर्ज करें (जैसे: name@example.com)।');
      return;
    }
    if (!body) {
      setErrorMsg('ईमेल का मैसेज खाली नहीं हो सकता।');
      return;
    }

    setPendingAction({
      kind,
      payload: { to, subject, body },
    });
  };

  const handleConfirmMutation = async () => {
    if (!pendingAction || !accessToken || submittingAction) return;
    setSubmittingAction(true);
    setErrorMsg(null);
    try {
      if (pendingAction.kind === 'send') {
        await sendGmailMessage(accessToken, pendingAction.payload);
        flashSuccess(`Email sent to ${pendingAction.payload.to}`);
      } else {
        await createGmailDraft(accessToken, pendingAction.payload);
        flashSuccess(`Draft saved in Gmail for ${pendingAction.payload.to}`);
      }
      setPendingAction(null);
      setDraftTo('');
      setDraftSubject('');
      setDraftBody('');
      setMode('read');
      void loadInbox(searchQuery);
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        setPendingAction(null);
        onTokenExpired();
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gmail action failed.');
      }
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSummarizeInboxWithAi = () => {
    if (messages.length === 0 || isAiStreaming) return;
    const digest = messages
      .slice(0, 6)
      .map(
        (m, i) =>
          `${i + 1}. ${m.unread ? '[UNREAD] ' : ''}From: ${m.from} | Subject: ${m.subject} | Snippet: ${m.snippet.slice(0, 120)}`
      )
      .join('\n');
    onAskAiWithEmailContext(
      `मेरे Gmail Inbox के ये ताज़ा ईमेल्स पढ़कर हिंदी में एक छोटा, क्लियर सारांश और ज़रूरी एक्शन पॉइंट्स बताओ:\n${digest}`
    );
  };

  const handleDraftReplyWithAi = (detail: GmailMessageDetail) => {
    if (isAiStreaming) return;
    onAskAiWithEmailContext(
      `इस ईमेल के लिए एक प्रोफेशनल और विनम्र रिप्लाई ड्राफ्ट लिखो (Subject और Body के साथ):\nFrom: ${detail.from}\nSubject: ${detail.subject}\nMessage:\n${detail.bodyText.slice(0, 900)}`
    );
  };

  // Unauthenticated / Re-auth screen with Official Google Sign-In Button
  if (needsAuth || !accessToken) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-8 flex items-center justify-center">
        <div className="w-full max-w-lg rounded-3xl holo-neon-card p-6 sm:p-8 flex flex-col items-center text-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-[var(--vsmart-accent)]/16 border border-[var(--vsmart-border)]/70 flex items-center justify-center shadow-[0_0_28px_-6px_var(--vsmart-shadow-a)]">
            <Mail className="w-8 h-8 text-[var(--vsmart-accent)]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-bold text-white font-display">
              Connect Your Gmail Account
            </h1>
            <p className="text-xs sm:text-sm vsmart-text-muted leading-relaxed max-w-md">
              हर यूज़र अपने लैपटॉप पर <strong className="text-white">Sign in with Google</strong> करके सिर्फ अपना ही Gmail सुरक्षित रूप से जोड़ता है। इसके बाद आप ईमेल पढ़ सकते हैं, VSmart से सारांश बनवा सकते हैं, और अपनी अनुमति से ड्राफ्ट या ईमेल भेज सकते हैं।
            </p>
          </div>

          {user?.email && (
            <div className="text-xs vsmart-text-accent bg-[var(--vsmart-accent)]/12 border border-[var(--vsmart-border)]/50 px-3.5 py-2 rounded-xl">
              Signed in as <strong>{user.email}</strong> — कृपया Gmail एक्सेस के लिए दोबारा Sign in करें।
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="w-full flex items-center gap-2 text-left text-xs text-rose-200 bg-rose-950/50 border border-rose-500/40 px-3.5 py-2.5 rounded-xl"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          {/* Official Google Sign-In Button Styling */}
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={isSigningIn}
            className="inline-flex items-center justify-center gap-3 px-6 h-11 rounded-full bg-white hover:bg-[#f8faff] active:bg-[#eef2fb] text-[#1f1f1f] border border-[#747775] font-medium text-sm shadow-md transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSigningIn ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#4285F4]" aria-hidden="true" />
            ) : (
              <svg
                version="1.1"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 48 48"
                className="w-5 h-5 shrink-0 block"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
                <path fill="none" d="M0 0h48v48H0z" />
              </svg>
            )}
            <span>{isSigningIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <div className="w-full pt-3 border-t border-[var(--vsmart-line)] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px] text-slate-200">
            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] flex flex-col items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
              <span>Private per User</span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] flex flex-col items-center gap-1">
              <Sparkles className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>AI Summary & Drafts</span>
            </div>
            <div className="p-2.5 rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] flex flex-col items-center gap-1">
              <CheckCircle2 className="w-4 h-4 text-fuchsia-300" aria-hidden="true" />
              <span>Confirm Before Send</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-y-auto lg:overflow-hidden px-3 sm:px-6 py-3 lg:py-3.5 gap-3 relative">
      {/* Top Connected Gmail Bar */}
      <div className="rounded-2xl holo-neon-card p-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Google account'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full border border-[var(--vsmart-border)] shrink-0"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-[var(--vsmart-accent)]/18 border border-[var(--vsmart-border)]/65 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {user?.displayName || 'Connected Gmail'}
            </div>
            <div className="text-[11px] vsmart-text-accent truncate">{user?.email}</div>
          </div>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-1.5 w-full sm:w-auto sm:flex-1 min-w-0 sm:min-w-[200px] max-w-md">
          <div className="vsmart-input flex-1 flex items-center gap-2 rounded-xl px-3 py-1.5">
            <Search className="w-3.5 h-3.5 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Gmail (e.g. from:boss, is:unread)..."
              className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-slate-400/80 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loadingList}
            className="vsmart-btn-soft px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-45"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSummarizeInboxWithAi}
            disabled={messages.length === 0 || isAiStreaming}
            className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-45"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--vsmart-accent)]" aria-hidden="true" />
            <span>AI Summary</span>
          </button>

          <button
            type="button"
            onClick={handleStartCompose}
            className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-white text-xs font-bold cursor-pointer"
          >
            <PenSquare className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Compose</span>
          </button>

          <button
            type="button"
            onClick={() => void loadInbox(searchQuery)}
            disabled={loadingList}
            className="p-1.5 rounded-xl bg-white/[0.05] border border-[var(--vsmart-line)] text-slate-300 hover:text-white hover:border-[var(--vsmart-border)] cursor-pointer transition-colors"
            title="Refresh Gmail inbox"
            aria-label="Refresh Gmail inbox"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/12 border border-rose-400/35 hover:border-rose-300 hover:bg-rose-500/20 text-xs font-medium text-rose-200 hover:text-white cursor-pointer transition-colors"
            title="Disconnect Gmail / Switch Account"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {(errorMsg || successNotice) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 px-4 py-2 rounded-xl text-xs border shrink-0 ${
            errorMsg
              ? 'bg-rose-950/50 border-rose-500/45 text-rose-200'
              : 'bg-emerald-950/45 border-emerald-400/45 text-emerald-200'
          }`}
        >
          <span className="truncate">{errorMsg || successNotice}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setSuccessNotice(null);
            }}
            className="cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2-Pane Inbox & Email Reader / Composer */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-3 overflow-visible lg:overflow-hidden">
        {/* Left: Inbox Message List */}
        <aside className="rounded-2xl holo-neon-card flex flex-col min-h-[260px] lg:min-h-0 overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--vsmart-line)] shrink-0">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <Inbox className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>Inbox</span>
            </div>
            <span className="text-[11px] font-mono vsmart-text-muted tabular-nums">
              {messages.length} loaded
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {loadingList ? (
              <div className="h-full flex items-center justify-center gap-2 text-xs vsmart-text-accent py-8">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Fetching your emails...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-xs vsmart-text-muted gap-2">
                <Mail className="w-7 h-7 text-[var(--vsmart-accent)]/60" aria-hidden="true" />
                <p>No emails found for this view.</p>
              </div>
            ) : (
              messages.map((msg) => {
                const active = selectedId === msg.id && mode === 'read';
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleOpenMessage(msg.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--vsmart-accent)]/14 border-[var(--vsmart-border)]/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'bg-white/[0.025] border-[var(--vsmart-line)] hover:bg-white/[0.05] hover:border-[var(--vsmart-border)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {msg.unread && (
                          <span className="w-2 h-2 rounded-full bg-[var(--vsmart-accent)] shrink-0" title="Unread" />
                        )}
                        <span
                          className={`text-xs truncate ${
                            msg.unread ? 'font-bold text-white' : 'font-medium text-slate-200'
                          }`}
                        >
                          {msg.from}
                        </span>
                      </div>
                      <span className="text-[10px] vsmart-text-muted shrink-0 tabular-nums">
                        {formatShortDate(msg.date)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold vsmart-text-accent truncate">
                      {msg.subject}
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                      {msg.snippet}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Email Reader or Composer */}
        <section className="rounded-2xl holo-neon-card flex flex-col min-h-[340px] lg:min-h-0 overflow-hidden">
          {mode === 'compose' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--vsmart-line)] shrink-0">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <PenSquare className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
                  <span>Compose Email</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('read')}
                  className="text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div>
                  <label htmlFor="gmail-compose-to" className="block text-[11px] font-semibold vsmart-text-muted mb-1">To</label>
                  <input
                    id="gmail-compose-to"
                    type="email"
                    value={draftTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                    placeholder="recipient@example.com"
                    className="vsmart-input w-full px-3 py-2 rounded-xl text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="gmail-compose-subject" className="block text-[11px] font-semibold vsmart-text-muted mb-1">Subject</label>
                  <input
                    id="gmail-compose-subject"
                    type="text"
                    value={draftSubject}
                    onChange={(e) => setDraftSubject(e.target.value)}
                    placeholder="Project Update"
                    className="vsmart-input w-full px-3 py-2 rounded-xl text-xs sm:text-sm"
                  />
                </div>
                <div className="flex-1 flex flex-col">
                  <label htmlFor="gmail-compose-body" className="block text-[11px] font-semibold vsmart-text-muted mb-1">Message</label>
                  <textarea
                    id="gmail-compose-body"
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    rows={10}
                    placeholder="अपना ईमेल मैसेज लिखें..."
                    className="vsmart-input w-full flex-1 min-h-[200px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm resize-y leading-relaxed"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3 border-t border-[var(--vsmart-line)] bg-white/[0.02] shrink-0">
                <button
                  type="button"
                  onClick={() => handleRequestMutation('draft')}
                  className="vsmart-btn-soft inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save Draft to Gmail</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRequestMutation('send')}
                  className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send Email</span>
                </button>
              </div>
            </div>
          ) : loadingDetail ? (
            <div className="flex-1 flex items-center justify-center gap-2 text-xs vsmart-text-accent">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Opening email...</span>
            </div>
          ) : !selectedDetail ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 vsmart-text-muted">
              <Mail className="w-10 h-10 text-[var(--vsmart-accent)]/60" aria-hidden="true" />
              <p className="text-sm font-semibold text-white">Select an email to read</p>
              <p className="text-xs max-w-xs">
                Click any message from your inbox on the left, or click <strong className="text-slate-100">Compose</strong> to draft or send an email through Gmail.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="px-4 py-3 border-b border-[var(--vsmart-line)] flex flex-wrap items-start justify-between gap-2 shrink-0">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm sm:text-base font-bold text-white leading-snug">
                    {selectedDetail.subject}
                  </h2>
                  <div className="text-xs vsmart-text-accent mt-1 truncate">
                    From: <span className="text-slate-200">{selectedDetail.from}</span>
                  </div>
                  {selectedDetail.date && (
                    <div className="text-[11px] vsmart-text-muted mt-0.5">{selectedDetail.date}</div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDraftReplyWithAi(selectedDetail)}
                    disabled={isAiStreaming}
                    className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>AI Reply Draft</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartReply(selectedDetail)}
                    className="vsmart-btn-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reply</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-black/25">
                <pre className="whitespace-pre-wrap break-words font-sans text-xs sm:text-sm text-slate-100 leading-relaxed">
                  {selectedDetail.bodyText}
                </pre>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Mandatory Explicit User Confirmation Dialog before Sending or Saving Gmail Draft */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmail-confirm-title"
          className="vsmart-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="vsmart-popover w-full max-w-md rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="gmail-confirm-title" className="text-base font-bold text-white">
                  {pendingAction.kind === 'send'
                    ? 'Confirm Sending Email?'
                    : 'Confirm Saving Draft to Gmail?'}
                </h3>
                <p className="text-xs vsmart-text-muted mt-0.5">
                  {pendingAction.kind === 'send'
                    ? 'यह ईमेल आपके Gmail अकाउंट से सीधे रिसीवर को भेज दिया जाएगा।'
                    : 'यह मैसेज आपके Gmail के Drafts फोल्डर में सेव किया जाएगा।'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={submittingAction}
                className="text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close confirmation dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-black/30 border border-[var(--vsmart-line)] p-3 space-y-1.5 text-xs">
              <div className="text-slate-200">
                <span className="text-[var(--vsmart-accent)] font-semibold">To:</span> {pendingAction.payload.to}
              </div>
              <div className="text-slate-200">
                <span className="text-[var(--vsmart-accent)] font-semibold">Subject:</span>{' '}
                {pendingAction.payload.subject}
              </div>
              <div className="pt-1.5 border-t border-[var(--vsmart-line)] text-slate-200 max-h-32 overflow-y-auto whitespace-pre-wrap break-words">
                {pendingAction.payload.body}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                disabled={submittingAction}
                className="vsmart-btn-soft px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmMutation()}
                disabled={submittingAction}
                className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submittingAction ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : pendingAction.kind === 'send' ? (
                  <Send className="w-3.5 h-3.5" />
                ) : (
                  <FileEdit className="w-3.5 h-3.5" />
                )}
                <span>
                  {submittingAction
                    ? 'Working...'
                    : pendingAction.kind === 'send'
                      ? 'Confirm & Send'
                      : 'Confirm & Save Draft'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
