import { useId, useState, type FormEvent } from "react";
import {
  addWish,
  removeWish,
  updateWish,
  useStore,
  wishesOf,
  type Wish,
} from "../store";
import { BackLink, Confirm, Icon, SaveButton, SaveError, go, useSave, useT } from "../ui";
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

export function MyWishes() {
  const t = useT();
  const s = useStore();
  const list = wishesOf(s, s.me!);
  const [confirming, setConfirming] = useState<string | null>(null);
  const removing = useSave();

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
                  <div className="icon-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`${t.edit}: ${w.title}`}
                      title={t.edit}
                      onClick={() => go(`/wishes/${w.id}`)}
                    >
                      <Icon name="pencil" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      aria-label={`${t.delete}: ${w.title}`}
                      title={t.delete}
                      aria-expanded={confirming === w.id}
                      onClick={() => {
                        removing.clearFailed();
                        setConfirming(confirming === w.id ? null : w.id);
                      }}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                </div>
                {confirming === w.id && (
                  <Confirm
                    text={t.deleteConfirm}
                    yes={t.yesDelete}
                    yesBusy={t.deleting}
                    no={t.noKeep}
                    busy={removing.busy}
                    failed={removing.failed}
                    onYes={async () => {
                      if (await removing.save(() => removeWish(w.id))) {
                        setConfirming(null);
                      }
                    }}
                    onNo={() => setConfirming(null)}
                  />
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="note">
        <Icon name="eyeOff" /> {t.secretNote}
      </p>
    </main>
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
  const wish = s.wishes.find((w) => w.id === id && w.ownerId === s.me);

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
        onSubmit={async (fields) => {
          await updateWish(id, fields);
          go("/wishes");
        }}
      />
    </main>
  );
}
