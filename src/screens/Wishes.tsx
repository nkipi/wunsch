import { useState, type FormEvent } from 'react';
import { addWish, removeWish, updateWish, useStore, wishesOf, type Wish } from '../store';
import { BackLink, Confirm, Icon, Link, go, useT } from '../ui';
import { Art } from '../art';
import { InlineAdd } from './InlineAdd';

export function safeHref(link: string): string | null {
  const v = link.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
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
        <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
          {t.openLink} <Icon name="link" />
        </a>
      )}
    </>
  );
}

export function MyWishes() {
  const t = useT();
  const s = useStore();
  const list = wishesOf(s, s.me!);
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <main className="page">
      <h1>{t.myWishes}</h1>
      <InlineAdd
        label={t.wishLabel}
        placeholder={t.wishPlaceholder}
        button={t.add}
        missing={t.wishMissing}
        onAdd={addWish}
      />

      {list.length === 0 ? (
        <div className="empty-state">
          <Art name="personList" />
          <p className="empty">{t.noWishes}</p>
        </div>
      ) : (
        <ul className="cards">
          {list.map((w) => (
            <li key={w.id} className="card">
              <WishBody wish={w} />
              {!w.details && !w.link && (
                <Link to={`/wishes/${w.id}`} className="text-link">
                  <Icon name="plus" /> {t.addDetails}
                </Link>
              )}
              {confirming === w.id ? (
                <Confirm
                  text={t.removeConfirm}
                  yes={t.yesRemove}
                  no={t.keep}
                  onYes={() => {
                    removeWish(w.id);
                    setConfirming(null);
                  }}
                  onNo={() => setConfirming(null)}
                />
              ) : (
                <div className="row">
                  <button type="button" className="btn btn-secondary" onClick={() => go(`/wishes/${w.id}`)}>
                    {t.edit}
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={() => setConfirming(w.id)}>
                    {t.remove}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="note">
        <Icon name="lock" /> {t.secretNote}
      </p>
    </main>
  );
}

export function EditWish({ id }: { id: string }) {
  const t = useT();
  const s = useStore();
  const wish = s.wishes.find((w) => w.id === id && w.ownerId === s.me);
  const [title, setTitle] = useState(wish?.title ?? '');
  const [details, setDetails] = useState(wish?.details ?? '');
  const [link, setLink] = useState(wish?.link ?? '');
  const [error, setError] = useState(false);

  if (!wish) {
    return (
      <main className="page">
        <BackLink to="/wishes" label={t.myWishes} />
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError(true);
      return;
    }
    updateWish(id, { title: title.trim(), details: details.trim(), link: link.trim() });
    go('/wishes');
  }

  return (
    <main className="page narrow">
      <BackLink to="/wishes" label={t.myWishes} />
      <h1>{t.editWish}</h1>
      <form onSubmit={submit} noValidate className="stack">
        <label className="field">
          <span className="label">{t.wishLabel}</span>
          <input
            className="input"
            placeholder={t.wishNamePlaceholder}
            aria-invalid={error}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(false);
            }}
          />
          {error && <span className="error">{t.wishMissing}</span>}
        </label>
        <label className="field">
          <span className="label">{t.detailsLabel}</span>
          <textarea
            className="input"
            rows={3}
            placeholder={t.detailsPlaceholder}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </label>
        <label className="field">
          <span className="label">{t.linkLabel}</span>
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder={t.linkPlaceholder}
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-primary btn-block">
          {t.save}
        </button>
      </form>
    </main>
  );
}
