import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { useConvexConnectionState } from 'convex/react';
import { dictionaries, type Dict } from './i18n';
import { initials } from './palette';
import { personColor, setLang, useStore, type Person } from './store';

export function useT(): Dict {
  return dictionaries[useStore().lang];
}

// ---------- routing (hash based, so it works on any static host) ----------

const RouteCtx = createContext<string[]>([]);
export const RouteProvider = RouteCtx.Provider;
export const useRoute = () => useContext(RouteCtx);

export function go(path: string) {
  window.location.hash = path;
  window.scrollTo(0, 0);
}

/**
 * Like `go`, but shows the new page before this tap's handler returns. A page
 * that focuses its field when it appears then gets the phone keyboard too:
 * iOS only opens it for focus that happens during the tap itself. The browser's
 * own `hashchange` follows a moment later and changes nothing. (#12)
 */
export function goNow(path: string) {
  window.location.hash = path;
  flushSync(() => window.dispatchEvent(new HashChangeEvent('hashchange')));
  window.scrollTo(0, 0);
}

export function Link({
  to,
  className,
  style,
  children,
}: {
  to: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <a href={`#${to}`} className={className} style={style} onClick={() => window.scrollTo(0, 0)}>
      {children}
    </a>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="back">
      <Icon name="arrowLeft" /> {label}
    </Link>
  );
}

// ---------- pieces ----------

/** Wordmark; always leads back to the landing page. */
export function Logo() {
  const t = useT();
  return (
    <Link to="/" className="logo">
      <span aria-label={t.homeLabel}>Wunsch</span>
      <span className="logo-star" aria-hidden="true">
        ✦
      </span>
    </Link>
  );
}

/** Each language is named in itself, so people find theirs even when they can't read the current one. */
const LANG_NAMES = { de: 'Deutsch', en: 'English' } as const;

/**
 * `compact`: short DE / EN for the top bar (full name kept for screen readers).
 * Otherwise full names at the same height as text inputs, for forms like Profile.
 */
export function LangSwitch({ compact = false }: { compact?: boolean }) {
  const { lang } = useStore();
  return (
    <div
      className={compact ? 'lang-switch lang-switch-compact' : 'lang-switch'}
      role="group"
      aria-label="Sprache / Language"
    >
      {(['de', 'en'] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          aria-label={compact ? LANG_NAMES[l] : undefined}
          onClick={() => setLang(l)}
        >
          {compact ? l.toUpperCase() : LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

/**
 * Confirmation for a destructive action, shown in place instead of a pop-up.
 * "Yes" is red, never the yellow of normal actions; "No" is the plain button.
 */
export function Confirm({
  text,
  yes,
  yesBusy,
  no,
  onYes,
  onNo,
  busy = false,
  failed = false,
  tone = 'danger',
  yesIcon,
}: {
  text: string;
  yes: string;
  /** The icon of the button that asked, before "yes": the trash for "Yes, delete". (#41) */
  yesIcon: string;
  /** What "yes" says while it is saving: "Deleting…". */
  yesBusy: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
  /** While saving: both buttons wait, and "yes" says what is happening. */
  busy?: boolean;
  /** Saving failed: the question stays, with the error under it, so the person can try again. */
  failed?: boolean;
  /**
   * Red by default: something gets deleted or stops working. Green when "yes"
   * loses nothing and is good news ("Yes, got it"): green box, green button. (#34)
   */
  tone?: 'danger' | 'success';
}) {
  return (
    <div className={`confirm${tone === 'success' ? ' confirm-success' : ''}`} role="alert">
      <p>{text}</p>
      {/* Short question: "no" first, the main action last (on the right), where the eye ends up. */}
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={onNo} disabled={busy}>
          {/* Text only: an × here could read as "delete". Only the action has an icon. (#41) */}
          {no}
        </button>
        <SaveButton className={`btn btn-${tone}`} busy={busy} busyLabel={yesBusy} onClick={onYes}>
          <Icon name={yesIcon} /> {yes}
        </SaveButton>
      </div>
      {failed && <SaveError />}
    </div>
  );
}

/**
 * Says a save worked: a green chip in place, next to or under its button,
 * shaped like "You're giving this", with an × to close it. It stays until the
 * person closes it or changes what was saved. The empty slot stays in the page,
 * so screen readers hear the text when it appears.
 */
export function Done({ text, onClose }: { text: string | null; onClose: () => void }) {
  const t = useT();
  return (
    <span className="done-slot" aria-live="polite">
      {text && (
        <span className="done-chip">
          {/* The tick in its own column, so wrapped text lines up beside it, never under it. */}
          <span className="done-body">
            <Icon name="tick" />
            <span>{text}</span>
          </span>
          <button type="button" className="done-close" aria-label={t.closeMessage} onClick={onClose}>
            <Icon name="close" />
          </button>
        </span>
      )}
    </span>
  );
}

// ---------- saving ----------

/**
 * Runs a write and remembers whether it is still running or has failed, so a
 * screen can disable its button meanwhile and show `SaveError` afterwards.
 * `save` resolves to true once the write worked; only then should the screen
 * move on, so nothing the person typed is lost when it fails.
 */
export function useSave() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // A ref as well as state, so a quick double tap can't start a second write.
  const running = useRef(false);

  async function save(write: () => Promise<unknown>): Promise<boolean> {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await write();
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return { busy, failed, save, clearFailed: () => setFailed(false) };
}

/**
 * The button that starts a save. While `busy` it waits and says what is going
 * on ("Saving…"). Both labels sit in the same spot, so the button is as wide
 * as the longer one and nothing jumps. Screen readers hear the new label once.
 */
export function SaveButton({
  busy,
  busyLabel,
  className = 'btn btn-primary',
  type = 'button',
  onClick,
  children,
}: {
  busy: boolean;
  busyLabel: string;
  className?: string;
  type?: 'button' | 'submit';
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button type={type} className={className} onClick={onClick} disabled={busy} aria-busy={busy || undefined}>
        <span className="btn-label">
          <span className="btn-label-idle">{children}</span>
          <span className="btn-label-busy">{busyLabel}</span>
        </span>
      </button>
      <span className="sr-only" aria-live="polite">
        {busy ? busyLabel : ''}
      </span>
    </>
  );
}

/** "That did not work…", shown next to the button whose save failed. */
export function SaveError() {
  const t = useT();
  return (
    <p className="error" role="alert">
      {t.saveFailed}
    </p>
  );
}

/** The browser's own idea of being online: it knows at once when Wi-Fi goes off. */
function useBrowserOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb);
      window.addEventListener('offline', cb);
      return () => {
        window.removeEventListener('online', cb);
        window.removeEventListener('offline', cb);
      };
    },
    () => navigator.onLine,
  );
}

/** True once `on` has stayed true for `ms`; false again as soon as it is not. */
function useHeldFor(on: boolean, ms: number): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!on) {
      setHeld(false);
      return;
    }
    const id = setTimeout(() => setHeld(true), ms);
    return () => clearTimeout(id);
  }, [on, ms]);
  return held;
}

/**
 * True while Wunsch can't reach the server. Three signals, because each one
 * alone misses cases:
 * - the browser says it is offline (Wi-Fi off, flight mode);
 * - the connection to Convex dropped or could never be made (Convex itself only
 *   notices a silent connection after a minute);
 * - a save has been waiting for 10 seconds (weak phone signal, where the
 *   browser still thinks it is online).
 * The first two wait 3 seconds, so a short reconnect doesn't flash a message.
 */
export function useOffline(): boolean {
  const c = useConvexConnectionState();
  const browserOnline = useBrowserOnline();
  const lost = !browserOnline || (!c.isWebSocketConnected && (c.hasEverConnected || c.connectionRetries > 0));
  const lostAWhile = useHeldFor(lost, 3000);
  const stuck = useHeldFor(c.inflightMutations > 0, 10000);
  return lostAWhile || stuck;
}

/**
 * Shown on top of a loaded page while the connection is lost. Writes made
 * meanwhile wait and are sent once it is back, so the person should know why
 * nothing moves.
 */
export function OfflineBanner() {
  const t = useT();
  const offline = useOffline();
  return (
    // Always in the page (empty while online), so screen readers announce it when it fills.
    <div className="offline-banner" role="status" aria-live="polite">
      {offline ? t.offline : ''}
    </div>
  );
}

const paths: Record<string, ReactNode> = {
  gift: (
    <>
      <rect x="3" y="8" width="18" height="4" rx="1" />
      <path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" />
      <path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </>
  ),
  arrowLeft: <path d="M19 12H5M12 19l-7-7 7-7" />,
  arrowRight: <path d="M5 12h14M12 5l7 7-7 7" />,
  chevron: <path d="M9 18l6-6-6-6" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronUp: <path d="m18 15-6-6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  link: (
    <>
      <path d="M15 3h6v6M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </>
  ),
  check: <path d="M20 6 9 17l-5-5" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  /** About as tall as it is wide, so it balances the × in the `Done` chip. */
  tick: <path d="M6 13 10 17.5 18 6.25" />,
  // Arrow curling back to the left (Lucide undo-2).
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  // Three joined dots (Lucide share-2): reads as "share" on every platform, unlike a box with an arrow.
  share: (
    <>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.7 3.6" />
      <path d="M6.6 6.6A17.5 17.5 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M2 2l20 20" />
    </>
  ),
  pencil: (
    <>
      <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </>
  ),
  // Floppy disk (Lucide save): every Save button. (#41)
  save: (
    <>
      <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
      <path d="M7 3v4a1 1 0 0 0 1 1h7" />
    </>
  ),
  // Door with an arrow out (Lucide log-out): leaving a group, signing a device out. (#41)
  logOut: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  // Two arrows in a circle (Lucide refresh-cw): a new link. Not the curved Undo arrow. (#41)
  refresh: (
    <>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </>
  ),
  trash: (
    <>
      <path d="M3 6h18" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  // Arrow up out of a tray (Lucide upload): Upload photo. (#14)
  upload: (
    <>
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m17 8-5-5-5 5" />
      <path d="M12 3v12" />
    </>
  ),
  // A picture with a sun and a hill (Lucide image): the empty photo place in Edit wish. (#14)
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
    </>
  ),
};

export function Icon({ name }: { name: keyof typeof paths | string }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/** Coloured square with the first two letters of the name. Decorative: the name is always shown next to it. */
export function Avatar({ person, size = 'md' }: { person: Person; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`avatar avatar-${size}`} style={{ background: personColor(person) }} aria-hidden="true">
      {initials(person.name)}
    </span>
  );
}

/**
 * Colours the whole page (and the bottom bar) while a screen is shown, e.g. a
 * group's page in the group's pale colour. Back to the grey paper on leave.
 */
export function usePageColor(color: string | undefined) {
  useEffect(() => {
    if (!color) return;
    // The phone's browser bar follows the page colour too.
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = meta?.content;
    document.body.style.setProperty('--page', color);
    if (meta) meta.content = color;
    return () => {
      document.body.style.removeProperty('--page');
      if (meta && before) meta.content = before;
    };
  }, [color]);
}

// ---------- copy and share a link ----------

/** True where the browser can open the system share sheet for a link (phones, Safari on the Mac, Chrome on Windows and macOS). */
export function canShareLink(url: string): boolean {
  if (typeof navigator.share !== 'function') return false;
  try {
    return navigator.canShare ? navigator.canShare({ url }) : true;
  } catch {
    return false;
  }
}

/** Selects the text of an element, so it can be copied by hand when the clipboard is not available. */
export function selectText(id: string) {
  const el = document.getElementById(id);
  if (el) window.getSelection()?.selectAllChildren(el);
}

/**
 * "Copy link" and, where the device has a share sheet, "Share link".
 * Used by the invite card and by "Use on another device", so both work the same.
 */
export function LinkActions({
  url,
  shareTitle,
  onCopyFailed,
}: {
  url: string | null;
  shareTitle: string;
  /** Called when the clipboard refuses, so the caller can show and select the link instead. */
  onCopyFailed: () => void;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 4000);
    return () => clearTimeout(id);
  }, [copied]);

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      onCopyFailed();
    }
  }

  return (
    <>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={copy} disabled={!url}>
          <Icon name={copied ? 'check' : 'copy'} /> {copied ? t.copied : t.copyLink}
        </button>
        {url && canShareLink(url) && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigator.share({ title: shareTitle, url }).catch(() => {})}
          >
            <Icon name="share" /> {t.shareLink}
          </button>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? t.copied : ''}
      </span>
    </>
  );
}
