import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  addWish,
  me,
  personColor,
  markReceived,
  putBackWish,
  removeWish,
  updateWish,
  useStore,
  wishesOf,
  type Wish,
} from "../store";
import { BackLink, Confirm, Icon, Link, SaveButton, SaveError, go, goNow, useSave, useT } from "../ui";
import { Art } from "../art";
import { Question } from "./Question";

export function safeHref(link: string): string | null {
  const v = link.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

export function WishBody({ wish }: { wish: Wish }) {
  const t = useT();
  const href = safeHref(wish.link);
  return (
    <>
      <h3 className="card-title">{wish.title}</h3>
      {wish.details && <p className="card-text">{wish.details}</p>}
      {href && (
        <a
          className="text-link"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t.openLink} <Icon name="link" />
        </a>
      )}
    </>
  );
}

type WishFields = Pick<Wish, "title" | "details" | "link">;

/**
 * A word longer than this can't fit on a phone line in a question anyway, so
 * the chip may break it anywhere and starts right after the words before it.
 */
const LONG_WORD = 20;
const hasLongWord = (name: string) => name.split(/\s+/).some((w) => w.length > LONG_WORD);

/** Names longer than this are cut short inside a question. */
const SHORT_NAME = 40;

/**
 * The name cut to about 40 characters, at the last space if there is one not
 * too far back, with "…"; null if it is short enough already.
 */
export function shortName(name: string): string | null {
  if (name.length <= SHORT_NAME) return null;
  const cut = name.slice(0, SHORT_NAME);
  const space = cut.lastIndexOf(" ");
  return `${(space >= SHORT_NAME / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Shared by "add a wish" and "edit wish": name and details are required, the link is optional. */
function WishForm({
  initial,
  submitLabel,
  busyLabel,
  submitIcon,
  onSubmit,
}: {
  initial?: WishFields;
  submitLabel: string;
  /** What the button says while saving: "Adding…". */
  busyLabel: string;
  submitIcon?: string;
  /** Saves the wish. The form stays filled in until this has worked. */
  onSubmit: (fields: WishFields) => Promise<unknown>;
}) {
  const t = useT();
  const id = useId();
  const { busy, failed, save } = useSave();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [link, setLink] = useState(initial?.link ?? "");
  const [errors, setErrors] = useState({ title: false, details: false });

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = { title: !title.trim(), details: !details.trim() };
    setErrors(next);
    if (next.title || next.details) {
      document
        .getElementById(next.title ? `${id}-title` : `${id}-details`)
        ?.focus();
      return;
    }
    save(() =>
      onSubmit({
        title: title.trim(),
        details: details.trim(),
        link: link.trim(),
      }),
    );
  }

  return (
    <form onSubmit={submit} noValidate className="stack">
      <div className="field">
        <label className="label" htmlFor={`${id}-title`}>
          {t.wishLabel}
        </label>
        <input
          id={`${id}-title`}
          className="input"
          placeholder={t.wishNamePlaceholder}
          aria-invalid={errors.title}
          aria-describedby={errors.title ? `${id}-title-error` : undefined}
          required
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setErrors((x) => ({ ...x, title: false }));
          }}
        />
        {errors.title && (
          <span className="error" id={`${id}-title-error`}>
            {t.wishMissing}
          </span>
        )}
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-details`}>
          {t.detailsLabel}
        </label>
        <textarea
          id={`${id}-details`}
          className="input"
          rows={3}
          placeholder={t.detailsPlaceholder}
          aria-invalid={errors.details}
          aria-describedby={errors.details ? `${id}-details-error` : undefined}
          required
          value={details}
          onChange={(e) => {
            setDetails(e.target.value);
            setErrors((x) => ({ ...x, details: false }));
          }}
        />
        {errors.details && (
          <span className="error" id={`${id}-details-error`}>
            {t.detailsMissing}
          </span>
        )}
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-link`}>
          {t.linkLabel}
        </label>
        <input
          id={`${id}-link`}
          className="input"
          type="url"
          inputMode="url"
          placeholder={t.linkPlaceholder}
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
      </div>
      {failed && <SaveError />}
      <SaveButton type="submit" className="btn btn-primary btn-block" busy={busy} busyLabel={busyLabel}>
        {submitIcon && <Icon name={submitIcon} />} {submitLabel}
      </SaveButton>
    </form>
  );
}

type Kind = "received" | "delete";

/**
 * One question open at a time, on one card: "Already got it?" or "Delete this
 * wish?". The button that opened it stays pressed in while it is open.
 */
function useWishQuestions() {
  const t = useT();
  const [asking, setAsking] = useState<{ id: string; kind: Kind } | null>(null);
  const answering = useSave();
  const isAsking = (id: string, kind: Kind) => asking?.id === id && asking.kind === kind;
  const toggle = (id: string, kind: Kind) => {
    answering.clearFailed();
    setAsking(isAsking(id, kind) ? null : { id, kind });
  };
  const question = (w: Wish, kind: Kind) =>
    isAsking(w.id, kind) && (
      <Confirm
        {...(kind === "received"
          ? { text: t.gotItConfirm, yes: t.yesGotIt, yesIcon: "gift", yesBusy: t.saving, no: t.noNotYet, tone: "success" as const }
          : { text: t.deleteConfirm, yes: t.yesDelete, yesIcon: "trash", yesBusy: t.deleting, no: t.noKeep })}
        busy={answering.busy}
        failed={answering.failed}
        onYes={async () => {
          const run = kind === "received" ? () => markReceived(w.id) : () => removeWish(w.id);
          if (await answering.save(run)) setAsking(null);
        }}
        onNo={() => setAsking(null)}
      />
    );
  const deleteButton = (w: Wish) => (
    <button
      type="button"
      className="icon-btn icon-btn-danger"
      aria-label={`${t.delete}: ${w.title}`}
      title={t.delete}
      aria-expanded={isAsking(w.id, "delete")}
      onClick={() => toggle(w.id, "delete")}
    >
      <Icon name="trash" />
    </button>
  );
  // On the Received page there is room to say it: an outlined red button with words.
  const deleteTextButton = (w: Wish) => (
    <button
      type="button"
      className="btn btn-danger-outline"
      aria-label={`${t.deleteWish}: ${w.title}`}
      aria-expanded={isAsking(w.id, "delete")}
      onClick={() => toggle(w.id, "delete")}
    >
      <Icon name="trash" /> {t.deleteWish}
    </button>
  );
  return { isAsking, toggle, question, deleteButton, deleteTextButton };
}

export function MyWishes() {
  const t = useT();
  const s = useStore();
  const all = wishesOf(s, s.me!);
  const list = all.filter((w) => !w.received);
  const got = all.length - list.length;
  const { isAsking, toggle, question, deleteButton } = useWishQuestions();
  // goNow: the first step's field gets focus, and the keyboard, during this tap. (#12)
  const newWishButton = (
    <button type="button" className="btn btn-primary" onClick={() => goNow("/wishes/new")}>
      <Icon name="plus" /> {t.newWish}
    </button>
  );

  return (
    <main className="page">
      {list.length === 0 ? (
        <>
          <h1>{t.myWishes}</h1>
          {/* Empty: the call to action lives inside the empty state. */}
          <div className="empty-state">
            <Art name="gift" className="art art-sm" />
            <p className="empty">{t.noWishes}</p>
            {newWishButton}
          </div>
        </>
      ) : (
        <>
          {/* The button sits beside the title; on phones under it, full width. (#12) */}
          <div className="list-head">
            <h1>{t.myWishes}</h1>
            {newWishButton}
          </div>
          <ul className="cards">
            {list.map((w) => (
              <li key={w.id} className="card">
                <div className="card-split">
                  <div className="card-body">
                    <WishBody wish={w} />
                  </div>
                  {/* Gift received, edit, delete: delete stays last. (#34) */}
                  <div className="icon-actions">
                    <button
                      type="button"
                      className="icon-btn icon-btn-success"
                      aria-label={`${t.gotIt}: ${w.title}`}
                      title={t.gotIt}
                      aria-expanded={isAsking(w.id, "received")}
                      onClick={() => toggle(w.id, "received")}
                    >
                      <Icon name="gift" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${t.edit}: ${w.title}`}
                      title={t.edit}
                      onClick={() => go(`/wishes/${w.id}`)}
                    >
                      <Icon name="pencil" />
                    </button>
                    {deleteButton(w)}
                  </div>
                </div>
                {question(w, "received")}
                {question(w, "delete")}
              </li>
            ))}
          </ul>
        </>
      )}

      {got > 0 && (
        // Received gifts have a page of their own, opened like a group or a person. (#34)
        <Link to="/wishes/received" className="card card-link received-link">
          <span className="card-body">
            <span className="card-title">{t.receivedTitle}</span>
            <span className="card-meta">{t.giftCount(got)}</span>
          </span>
          <Icon name="chevron" />
        </Link>
      )}

      <p className="note">
        <Icon name="eyeOff" /> {t.secretNote}
      </p>
    </main>
  );
}

/** The gifts the person marked as received, until put back or deleted. (#34) */
export function ReceivedWishes() {
  const t = useT();
  const s = useStore();
  const got = wishesOf(s, s.me!).filter((w) => w.received);
  const { question, deleteTextButton } = useWishQuestions();

  return (
    <main className="page">
      <BackLink to="/wishes" label={t.myWishes} />
      <h1>{t.receivedTitle}</h1>
      {got.length === 0 ? (
        <p className="empty">{t.noReceived}</p>
      ) : (
        <ul className="cards">
          {got.map((w) => (
            <li key={w.id} className="card card-received">
              <WishBody wish={w} />
              {/* Side by side; on phones they stack, full width, in the same order. */}
              <PutBackButton wishId={w.id}>{deleteTextButton(w)}</PutBackButton>
              {question(w, "delete")}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

/** "Put back on my list": nothing is lost, so it acts at once. (#34) */
function PutBackButton({ wishId, children }: { wishId: string; children: ReactNode }) {
  const t = useT();
  const { busy, failed, save } = useSave();
  return (
    <>
      <div className="row">
        <SaveButton
          className="btn btn-secondary"
          busy={busy}
          busyLabel={t.saving}
          onClick={() => save(() => putBackWish(wishId))}
        >
          <Icon name="undo" /> {t.putBack}
        </SaveButton>
        {children}
      </div>
      {failed && <SaveError />}
    </>
  );
}

/**
 * Adding a wish, one question per step: name, details, shop link. (#12)
 *
 * The wish is saved on leaving step 2, once name and details are there, so
 * closing the app on the link step loses nothing; step 3 only adds the link.
 * That save runs while step 3 is already showing: moving on has to happen
 * during the tap, or phones won't open the keyboard for the next field.
 */
export function NewWish() {
  const t = useT();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [link, setLink] = useState("");
  const [missing, setMissing] = useState(false);
  // The step 2 save failed (offline, say); "Save wish" tries again.
  const [earlyFailed, setEarlyFailed] = useState(false);
  const { busy, failed, save } = useSave();
  // The wish once it exists, and the saves in flight, one after another.
  const wishId = useRef<string | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());

  const fields = () => ({ title: title.trim(), details: details.trim(), link: link.trim() });

  /** Creates the wish the first time, updates it after that. */
  function write(f: ReturnType<typeof fields>) {
    const next = writes.current
      .catch(() => {})
      .then(async () => {
        if (wishId.current) await updateWish(wishId.current, f);
        else wishId.current = await addWish(f);
      });
    writes.current = next;
    return next;
  }

  function show(n: 1 | 2 | 3) {
    flushSync(() => {
      setMissing(false);
      setStep(n);
    });
  }

  const of3 = (n: number) => t.stepOf(n, 3);

  // The wish's name inside the question, in a chip of the person's own colour.
  const s = useStore();
  const myself = me(s);
  // A long name is cut short, with a small button to show all of it. (#12)
  const [nameOpen, setNameOpen] = useState(false);
  const name = title.trim();
  const short = shortName(name);
  const named = ([before, after]: [string, string]) => ({
    question: (
      <>
        {before}{" "}
        <span
          className={hasLongWord(name) ? "name-chip name-chip-long" : "name-chip"}
          style={myself ? { background: personColor(myself) } : undefined}
        >
          {!short ? (
            name
          ) : (
            <>
              {(nameOpen ? name : short).slice(0, -1)}
              {/* The last character and the button stay together, so the button never sits on a line alone. */}
              <span className="nowrap">
                {(nameOpen ? name : short).slice(-1)}
                <button
              type="button"
              className="name-toggle"
              aria-expanded={nameOpen}
              aria-label={nameOpen ? t.showLess : t.showWholeName}
              title={nameOpen ? t.showLess : t.showWholeName}
              // Keep focus, and the phone keyboard, in the field.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setNameOpen((o) => !o)}
            >
                  <Icon name={nameOpen ? "chevronUp" : "chevronDown"} />
                </button>
              </span>
            </>
          )}
        </span>
        {after.startsWith("?") ? after : ` ${after}`}
      </>
    ),
    questionText: `${before} ${name}${after.startsWith("?") ? after : ` ${after}`}`,
  });

  if (step === 1) {
    return (
      <Question
        stepKey={1}
        back={{ to: "/wishes", label: t.myWishes }}
        progress={{ step: 1, total: 3, label: of3(1) }}
        question={t.wishQuestion}
        wrap
        placeholder={t.wishExample}
        enterKeyHint="next"
        value={title}
        onChange={(v) => {
          setTitle(v);
          setMissing(false);
        }}
        error={missing ? t.wishMissing : null}
        button={t.continueDetails}
        buttonIcon="arrowRight"
        iconAfter
        onSubmit={() => (title.trim() ? show(2) : setMissing(true))}
      />
    );
  }

  if (step === 2) {
    return (
      <Question
        stepKey={2}
        back={{ onClick: () => show(1), label: t.back }}
        progress={{ step: 2, total: 3, label: of3(2) }}
        {...named(t.detailsQuestion)}
        multiline
        placeholder={t.detailsExample}
        enterKeyHint="next"
        value={details}
        onChange={(v) => {
          setDetails(v);
          setMissing(false);
        }}
        error={missing ? t.detailsMissing : null}
        button={t.continueLink}
        buttonIcon="arrowRight"
        iconAfter
        onSubmit={() => {
          if (!details.trim()) {
            setMissing(true);
            return;
          }
          setEarlyFailed(false);
          write(fields()).catch(() => setEarlyFailed(true));
          show(3);
        }}
      />
    );
  }

  return (
    <Question
      stepKey={3}
      back={{ onClick: () => show(2), label: t.back }}
      progress={{ step: 3, total: 3, label: of3(3) }}
      {...named(t.linkQuestion)}
      inputMode="url"
      placeholder={t.linkPlaceholder}
      enterKeyHint="done"
      value={link}
      onChange={setLink}
      note={t.linkNote}
      button={t.saveWish}
      buttonIcon="save"
      busy={busy}
      busyLabel={t.saving}
      failed={(earlyFailed || failed) && !busy}
      onSubmit={async () => {
        setEarlyFailed(false);
        if (await save(() => write(fields()))) go("/wishes");
      }}
    />
  );
}

export function EditWish({ id }: { id: string }) {
  const t = useT();
  const s = useStore();
  // A received wish can't be edited; it has to go back on the list first.
  const wish = s.wishes.find((w) => w.id === id && w.ownerId === s.me && !w.received);

  if (!wish) {
    return (
      <main className="page">
        <BackLink to="/wishes" label={t.myWishes} />
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  return (
    <main className="page">
      <BackLink to="/wishes" label={t.myWishes} />
      <h1>{t.editWish}</h1>
      <WishForm
        initial={wish}
        submitLabel={t.saveChanges}
        busyLabel={t.saving}
        submitIcon="save"
        onSubmit={async (fields) => {
          await updateWish(id, fields);
          go("/wishes");
        }}
      />
    </main>
  );
}
