import {
  BookOpen,
  Brain,
  Camera,
  CheckCircle2,
  Code2,
  Cpu,
  ExternalLink,
  FileText,
  HardDrive,
  HelpCircle,
  KeyRound,
  Keyboard,
  LayoutGrid,
  Mail,
  Mic,
  Play,
  Settings,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import type { ActiveTab } from './TopNav.tsx';

interface UserGuideViewProps {
  assistantName: string;
  onSelectTab: (tab: ActiveTab) => void;
  onTryCommand: (command: string) => void;
  onToggleVoice: () => void;
  onOpenOnboarding: () => void;
}

const SAMPLE_VOICE_COMMANDS: Array<{ category: string; command: string; description: string }> = [
  {
    category: 'Daily Briefing',
    command: 'Give me my daily briefing',
    description: 'Checks live system telemetry, pending reminders, and top tasks with a spoken summary.',
  },
  {
    category: 'Web & Media',
    command: 'Open YouTube and play lo-fi study music',
    description: 'Launches YouTube or any website directly in your default browser.',
  },
  {
    category: 'AI Coding',
    command: 'Build a modern portfolio website for me',
    description: 'Scaffolds a full project in Code Studio and opens live preview in your browser or PC editor.',
  },
  {
    category: 'Screen Vision',
    command: 'Take a screenshot and analyze it',
    description: 'Captures your screen and explains errors, UI layouts, or next steps.',
  },
  {
    category: 'Desktop Apps',
    command: 'Open system apps',
    description: 'Scans installed apps on your PC so you can launch them in one click.',
  },
  {
    category: 'Productivity',
    command: 'Show my tasks and reminders',
    description: 'Create, check off, and review tasks, notes, and reminders hands-free.',
  },
];

const SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'Alt + V', action: 'Start or stop Voice Listening (or interrupt active speech)' },
  { keys: 'Ctrl + K', action: 'Open the Quick Command Palette' },
  { keys: 'Ctrl + Shift + Space', action: 'Toggle the Floating Mini Voice Bar' },
  { keys: 'Esc', action: 'Immediately stop assistant speech or streaming output' },
];

export function UserGuideView({
  assistantName,
  onSelectTab,
  onTryCommand,
  onToggleVoice,
  onOpenOnboarding,
}: UserGuideViewProps) {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-10">
        {/* Hero Header */}
        <section className="rounded-2xl holo-neon-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--vsmart-accent)]">
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>VSmart AI · Complete User Guide</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white font-display tracking-tight">
              How to Use {assistantName} — Step-by-Step Guide
            </h1>
            <p className="text-sm vsmart-text-muted max-w-2xl leading-relaxed">
              Learn how to activate your desktop license, talk to the interactive center hologram,
              build software in Code Studio, connect Gmail, analyze documents, and run 100% free
              offline AI using Local Ollama.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onSelectTab('console');
                onToggleVoice();
              }}
              className="holo-gloss-btn vsmart-btn-primary inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-bold transition-all cursor-pointer"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Start Voice Now</span>
            </button>
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="vsmart-btn-soft inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[var(--vsmart-accent)]" aria-hidden="true" />
              <span>Quick Setup Tour</span>
            </button>
          </div>
        </section>

        {/* Step-by-Step Getting Started */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>Quick Start in 3 Simple Steps</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <article className="rounded-2xl holo-neon-card p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="w-9 h-9 rounded-xl bg-[var(--vsmart-accent)]/15 border border-[var(--vsmart-border)]/65 flex items-center justify-center text-[var(--vsmart-accent)] mb-3">
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-bold text-white">Step 1 · Activate Your License</h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  On first launch of the desktop app, enter your purchase email and 16-character
                  license key (
                  <span className="font-mono vsmart-text-accent">XXXX-XXXX-XXXX-XXXX</span>). Each
                  license binds securely to one laptop and can be deactivated before transferring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('settings')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vsmart-accent)] hover:text-white cursor-pointer transition-colors"
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View License Status</span>
              </button>
            </article>

            <article className="rounded-2xl holo-neon-card p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="w-9 h-9 rounded-xl bg-fuchsia-500/15 border border-fuchsia-400/40 flex items-center justify-center text-fuchsia-300 mb-3">
                  <Mic className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-bold text-white">Step 2 · Talk to the Center Hologram</h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Click the animated hologram in the center of the screen or press the Mic
                  button (or <span className="font-mono vsmart-text-accent">Alt + V</span>). Speak
                  naturally in English, Hindi, Hinglish, or Marathi — your Live Chat streams on the
                  right while the hologram reacts live in the center.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('console')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vsmart-accent)] hover:text-white cursor-pointer transition-colors"
              >
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Go to Home Stage</span>
              </button>
            </article>

            <article className="rounded-2xl holo-neon-card p-4 sm:p-5 flex flex-col justify-between gap-3">
              <div>
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300 mb-3">
                  <HardDrive className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-bold text-white">Step 3 · Choose Cloud AI or Offline Mode</h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Open Settings to customize your AI Brain (Cloud AI or 100% Free Local Ollama),
                  switch between male/female studio voices, tune speech speed, and adjust language
                  preferences anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectTab('settings')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vsmart-accent)] hover:text-white cursor-pointer transition-colors"
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open AI & Voice Settings</span>
              </button>
            </article>
          </div>
        </section>

        {/* Gemini API Key Setup Guide */}
        <section className="rounded-2xl holo-neon-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>अपना Free Gemini API Key कैसे Add करें — Step-by-Step</span>
            </h2>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--vsmart-accent)] hover:text-white transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              Google AI Studio खोलें →
            </a>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            By default VSmart AI एक shared server connection या Local Ollama use करता है। अगर आप
            अपना खुद का <span className="font-semibold text-white">free Gemini API Key</span> add
            करें तो VSmart directly आपके personal Google quota से चलेगा — fast, reliable, और
            unlimited free tier के साथ।
          </p>

          <ol className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-300">
            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-4 space-y-2">
              <div className="font-bold vsmart-text-accent text-[11px] uppercase tracking-wider">
                Step 1 · API Key बनाएं (Free)
              </div>
              <p className="leading-relaxed">
                Browser में जाएं:{' '}
                <span className="font-mono text-white bg-black/30 px-1.5 py-0.5 rounded">
                  aistudio.google.com/apikey
                </span>
              </p>
              <ul className="space-y-1 pl-3 list-disc list-outside marker:text-[var(--vsmart-accent)]">
                <li>अपने Google account से Sign in करें।</li>
                <li>
                  <strong className="text-white">Create API key</strong> पर click करें।
                </li>
                <li>Generate हुई key को copy करके safe रखें — किसी के साथ share न करें।</li>
              </ul>
            </li>

            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-4 space-y-2">
              <div className="font-bold vsmart-text-accent text-[11px] uppercase tracking-wider">
                Step 2 · Windows Environment Variable खोलें
              </div>
              <ul className="space-y-1 pl-3 list-disc list-outside marker:text-[var(--vsmart-accent)] leading-relaxed">
                <li>
                  <span className="inline-flex items-center gap-1 font-mono text-white bg-black/30 px-1.5 py-0.5 rounded text-[11px]">
                    Windows Key
                  </span>{' '}
                  दबाएं।
                </li>
                <li>
                  Search करें:{' '}
                  <span className="font-semibold text-white">Environment Variables</span>
                </li>
                <li>
                  Click करें:{' '}
                  <span className="font-semibold text-white">
                    Edit environment variables for your account
                  </span>
                </li>
                <li>
                  Bottom में{' '}
                  <span className="font-semibold text-white">Environment Variables...</span> button
                  पर click करें।
                </li>
              </ul>
            </li>

            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-4 space-y-2">
              <div className="font-bold vsmart-text-accent text-[11px] uppercase tracking-wider">
                Step 3 · नई User Variable Add करें
              </div>
              <ul className="space-y-1 pl-3 list-disc list-outside marker:text-[var(--vsmart-accent)] leading-relaxed">
                <li>
                  <span className="font-semibold text-white">User variables</span> box में{' '}
                  <span className="font-semibold text-white">New...</span> click करें।
                </li>
                <li>
                  Variable name:{' '}
                  <code className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-emerald-300 font-mono">
                    GEMINI_API_KEY
                  </code>
                </li>
                <li>
                  Variable value: <span className="text-white">आपकी copied API key paste करें।</span>
                </li>
                <li>
                  <span className="font-semibold text-white">OK → OK → OK</span> click करके सभी
                  windows बंद करें।
                </li>
              </ul>
            </li>

            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-4 space-y-2">
              <div className="font-bold vsmart-text-accent text-[11px] uppercase tracking-wider">
                Step 4 · VSmart AI Restart करें
              </div>
              <ul className="space-y-1 pl-3 list-disc list-outside marker:text-[var(--vsmart-accent)] leading-relaxed">
                <li>
                  Windows Taskbar के bottom-right में{' '}
                  <span className="font-semibold text-white">System Tray</span> icon को
                  right-click करें।
                </li>
                <li>
                  <span className="font-semibold text-white">Quit</span> select करके VSmart पूरी
                  तरह बंद करें।
                </li>
                <li>Desktop या Start Menu से VSmart AI फिर से खोलें।</li>
                <li>
                  अब VSmart automatically आपकी{' '}
                  <code className="text-emerald-300 font-mono text-[11px]">GEMINI_API_KEY</code>{' '}
                  read करेगा।
                </li>
              </ul>
              <p className="text-[11px] text-amber-200/80 mt-1">
                💡 Key बदलनी हो तो वही Step 2–3 repeat करें और variable Edit करें।
              </p>
            </li>
          </ol>
        </section>

        {/* Free Offline Local Ollama Setup */}
        <section className="rounded-2xl holo-neon-card p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
              <span>100% Free Offline AI Setup (Local Ollama)</span>
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab('settings')}
              className="text-xs font-semibold text-[var(--vsmart-accent)] hover:text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              Check Ollama in Settings →
            </button>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-3.5 space-y-1">
              <div className="font-bold vsmart-text-accent">Step 1 · Install Ollama</div>
              <p className="leading-relaxed">
                Download and install Ollama on your Windows PC from{' '}
                <span className="font-mono text-white">ollama.com</span>.
              </p>
            </li>
            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-3.5 space-y-1">
              <div className="font-bold vsmart-text-accent">Step 2 · Download a Local Model</div>
              <p className="leading-relaxed">
                Open PowerShell and run:{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-emerald-300">
                  ollama pull llama3.1:8b
                </code>{' '}
                (or <span className="font-mono">qwen2.5:3b</span> for 8 GB RAM laptops).
              </p>
            </li>
            <li className="rounded-xl bg-white/[0.03] border border-[var(--vsmart-line)] p-3.5 space-y-1">
              <div className="font-bold vsmart-text-accent">Step 3 · Enable in Settings</div>
              <p className="leading-relaxed">
                Go to Settings → AI Brain, select <strong>Local Ollama</strong>, pick your installed
                model, and click Save. VSmart will now run locally at zero cost.
              </p>
            </li>
          </ol>
        </section>

        {/* Try Sample Commands */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
            <Play className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            <span>Example Voice & Chat Commands (Click Any Card to Run)</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {SAMPLE_VOICE_COMMANDS.map((item) => (
              <button
                key={item.command}
                type="button"
                onClick={() => onTryCommand(item.command)}
                className="text-left rounded-2xl holo-neon-card p-4 transition-all cursor-pointer group"
              >
                <div className="text-[11px] font-semibold text-[var(--vsmart-accent)] mb-1">{item.category}</div>
                <div className="text-sm font-bold text-white group-hover:text-[var(--vsmart-accent-text)] transition-colors">
                  &ldquo;{item.command}&rdquo;
                </div>
                <p className="text-xs vsmart-text-muted mt-1.5 leading-relaxed">{item.description}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Core Modules Overview */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
            <span>Core Workspace Features</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-2xl holo-neon-card p-4 flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-[var(--vsmart-accent)]/15 border border-[var(--vsmart-border)]/60 flex items-center justify-center text-[var(--vsmart-accent)] shrink-0">
                <Code2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Code Studio & PC Editor Launcher</h3>
                <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
                  Ask {assistantName} to create any website, script, or app. It builds multi-file
                  projects, runs safety checks, previews live HTML in your browser, and opens them
                  directly inside VS Code, Cursor, or PyCharm on your PC.
                </p>
              </div>
            </div>

            <div className="rounded-2xl holo-neon-card p-4 flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 flex items-center justify-center text-fuchsia-300 shrink-0">
                <Mail className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Gmail Workspace</h3>
                <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
                  Open the Gmail tab in the left sidebar and sign in with Google. You can then ask
                  VSmart by voice to read unread emails, summarize long threads, or draft replies.
                </p>
              </div>
            </div>

            <div className="rounded-2xl holo-neon-card p-4 flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                <FileText className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">PDF / Document & Screenshot AI</h3>
                <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
                  Drag and drop any PDF, CSV, Markdown, or source file into the bottom command bar,
                  or attach a live screenshot — VSmart extracts the content and answers questions
                  immediately.
                </p>
              </div>
            </div>

            <div className="rounded-2xl holo-neon-card p-4 flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                <Brain className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Memory Vault & Automation Routines</h3>
                <p className="text-xs vsmart-text-muted mt-1 leading-relaxed">
                  Store persistent preferences, project context, and multi-step routines (like
                  Morning Briefing or Codebase Audit) so {assistantName} remembers how you work.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Keyboard Shortcuts & Voice Tips */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-2xl holo-neon-card p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[var(--vsmart-accent)] shrink-0" aria-hidden="true" />
              <span>Keyboard Shortcuts</span>
            </h2>
            <div className="divide-y divide-[var(--vsmart-line)]">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <span className="text-slate-200">{s.action}</span>
                  <kbd className="px-2 py-1 rounded-lg bg-black/35 border border-[var(--vsmart-line)] font-mono text-[11px] font-semibold vsmart-text-accent whitespace-nowrap shrink-0">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl holo-neon-card p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Voice & Microphone Tips</span>
            </h2>
            <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
              <li className="flex items-start gap-2">
                <Camera className="w-3.5 h-3.5 text-[var(--vsmart-accent)] mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-white">Allow Microphone Access:</strong> Use the Mic dropdown in the top bar or enable microphone permissions in Windows Privacy Settings.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Mic className="w-3.5 h-3.5 text-emerald-300 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-white">Instant Voice Fetch:</strong> Pause briefly (~1 second) after speaking to
                  auto-submit, or tap the Mic / Hologram once to send immediately.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Volume2 className="w-3.5 h-3.5 text-fuchsia-300 mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <strong className="text-white">Interrupt Anytime:</strong> Say &ldquo;Stop&rdquo; or click the Mic button
                  while {assistantName} is speaking to immediately interrupt and give a new command.
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
