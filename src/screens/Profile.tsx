import { useState, type FormEvent } from 'react';
import { deviceLink, resetAll, setName, switchPerson, useStore, useSwitchable } from '../store';
import { Avatar, Confirm, Icon, go, useT } from '../ui';
import { QrCode } from '../qr';

export function Profile() {
  const t = useT();
  const s = useStore();
  const current = s.people[s.me!];
  const [name, setValue] = useState(current.name);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [linkFailed, setLinkFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const switchable = useSwitchable(s);

  async function revealLink() {
    setLinkFailed(false);
    const l = link ?? (await deviceLink().catch(() => null));
    if (!l) {
      setLinkFailed(true);
      return;
    }
    setLink(l);
    setShowLink(true);
  }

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

      <section className="section" aria-labelledby="device-title">
        <h2 className="section-title" id="device-title">
          {t.deviceTitle}
        </h2>
        <p className="section-text">{t.deviceText}</p>
        {showLink && link ? (
          <div className="panel">
            <QrCode text={link} label={t.qrLabel} />
            <p className="qr-hint">{t.qrHint}</p>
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
          <>
            <button type="button" className="btn btn-secondary" onClick={revealLink}>
              <Icon name="link" /> {t.showDeviceLink}
            </button>
            {linkFailed && (
              <p className="error" role="alert">
                {t.saveFailed}
              </p>
            )}
          </>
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
