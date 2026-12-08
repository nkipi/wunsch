import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  addWish,
  markReceived,
  putBackWish,
  removeWish,
  updateWish,
  useStore,
  wishesOf,
  type Wish,
} from "../store";
import { BackLink, Confirm, Icon, Link, SaveButton, SaveError, go, useSave, useT } from "../ui";
import { Art } from "../art";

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

  return (
    <main className="page">
      <h1>{t.myWishes}</h1>

      {list.length === 0 ? (
        // Empty: the call to action lives inside the empty state.
        <div className="empty-state">
          <Art name="gift" className="art art-sm" />
          <p className="empty">{t.noWishes}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => go("/wishes/new")}
          >
            <Icon name="plus" /> {t.newWish}
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="btn btn-primary page-action"
            onClick={() => go("/wishes/new")}
          >
            <Icon name="plus" /> {t.newWish}
          </button>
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

export function NewWish() {
  const t = useT();
  return (
    <main className="page">
      <BackLink to="/wishes" label={t.myWishes} />
      <h1>{t.newWish}</h1>
      <WishForm
        submitLabel={t.addWish}
        busyLabel={t.adding}
        submitIcon="plus"
        onSubmit={async (fields) => {
          await addWish(fields);
          go("/wishes");
        }}
      />
    </main>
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
