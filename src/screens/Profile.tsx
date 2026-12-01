import { useState, type FormEvent } from 'react';
import { deviceLink, resetAll, setLang, setName, switchPerson, useStore, useSwitchable } from '../store';
import { Avatar, Confirm, Icon, go, useT } from '../ui';

export function Profile() {
  const t = useT();
  const s = useStore();
  const current = s.people[s.me!];
  const [name, setValue] = useState(current.name);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);
  const switchable = useSwitchable(s);
  const link = deviceLink();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      return;
    }
    setName(name).then(() => setSaved(true));
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const el = document.getElementById('device-url');
      if (el) window.getSelection()?.selectAllChildren(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 4000);
  }

  return (
    <main className="page">
      <div className="person-head">
        <Avatar person={current} size="lg" />
        <h1>{t.profileTitle}</h1>
      </div>
      <p className="lead">{t.deviceNote}</p>

      <form onSubmit={submit} noValidate className="section">
        <label className="field">
          <span className="section-title">{t.yourName}</span>
          <input
            className="input"
            placeholder={t.namePlaceholder}
            aria-invalid={error}
            value={name}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
              setSaved(false);
            }}
          />
          {error && <span className="error">{t.nameMissing}</span>}
        </label>
        <div className="actions">
          <button type="submit" className="btn btn-primary">
            {t.save}
          </button>
          <span className="saved" aria-live="polite">
            {saved ? `✓ ${t.saved}` : ''}
          </span>
        </div>
      </form>

      <section className="section" aria-labelledby="lang-title">
        <h2 className="section-title" id="lang-title">
          {t.language}
        </h2>
        <div className="segmented" role="radiogroup" aria-labelledby="lang-title">
          {(
            [
              ['de', 'Deutsch'],
              ['en', 'English'],
            ] as const
          ).map(([code, label]) => (
            <button
              key={code}
              type="button"
              role="radio"
              aria-checked={s.lang === code}
              onClick={() => setLang(code)}
            >
              {s.lang === code && <Icon name="check" />}
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="device-title">
        <h2 className="section-title" id="device-title">
          {t.deviceTitle}
        </h2>
        <p className="section-text">{t.deviceText}</p>
        {showLink && link ? (
          <div className="panel">
            <p className="invite-url" id="device-url">
              {link}
            </p>
            <p className="note">
              <Icon name="lock" /> {t.deviceWarning}
            </p>
            <div className="row">
              <button type="button" className="btn btn-primary" onClick={copyLink}>
                <Icon name={copied ? 'check' : 'copy'} /> {copied ? t.copied : t.copyLink}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowLink(false)}>
                {t.hideLink}
              </button>
            </div>
            <span className="sr-only" aria-live="polite">
              {copied ? t.copied : ''}
            </span>
          </div>
        ) : (
          <button type="button" className="btn btn-secondary" onClick={() => setShowLink(true)}>
            <Icon name="link" /> {t.showDeviceLink}
          </button>
        )}
      </section>

      {__SHOW_PROTOTYPE_TOOLS__ && (
        <section className="section proto" aria-labelledby="proto-title">
          <h2 className="section-title" id="proto-title">
            {t.protoTitle}
          </h2>
          <p className="section-text">{t.protoText}</p>
          <label className="field">
            <span className="label">{t.viewAs}</span>
            <select
              className="input"
              value={s.me!}
              onChange={(e) => {
                switchPerson(e.target.value);
                go('/wishes');
              }}
            >
              {switchable.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="actions">
            {resetting ? (
              <Confirm
                text={t.resetConfirm}
                yes={t.yesReset}
                no={t.keep}
                onYes={() => {
                  resetAll().then(() => go('/'));
                }}
                onNo={() => setResetting(false)}
              />
            ) : (
              <button type="button" className="btn btn-quiet btn-danger" onClick={() => setResetting(true)}>
                {t.resetData}
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
