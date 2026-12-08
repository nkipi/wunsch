import { useEffect, useState, type FormEvent } from 'react';
import { deviceLink, resetAll, setName, switchPerson, useStore, useSwitchable } from '../store';
import { Avatar, Confirm, Icon, LangSwitch, LinkActions, SaveButton, SaveError, go, selectText, useSave, useT } from '../ui';
import { QrCode } from '../qr';

/**
 * Drawn while the link is hidden. Blurring the real QR code is not enough
 * (a lightly blurred code can still be scanned), so the real one is only
 * drawn once the person presses Show.
 */
const HIDDEN_CODE = 'wunsch-hidden-'.repeat(4);
const hiddenUrl = () => `${location.origin}${location.pathname}#/d/••••••••••••`;

export function Profile() {
  const t = useT();
  const s = useStore();
  const current = s.people[s.me!];
  const [name, setValue] = useState(current.name);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [shown, setShown] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [linkFailed, setLinkFailed] = useState(false);
  const switchable = useSwitchable(s);
  const naming = useSave();
  const reset = useSave();

  // Fetched up front: Copy and Share must run straight from the tap (Safari
  // refuses both after waiting for the server), and they work while hidden.
  useEffect(() => {
    let live = true;
    deviceLink()
      .catch(() => null)
      .then((l) => {
        if (!live) return;
        if (l) setLink(l);
        else setLinkFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      return;
    }
    naming.save(() => setName(name)).then((ok) => setSaved(ok));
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
        {naming.failed && <SaveError />}
        <div className="actions">
          <SaveButton type="submit" busy={naming.busy} busyLabel={t.saving}>
            {t.saveName}
          </SaveButton>
          <span className="saved" aria-live="polite">
            {saved ? `✓ ${t.saved}` : ''}
          </span>
        </div>
      </form>

      <section className="section" aria-labelledby="lang-title">
        <h2 className="section-title" id="lang-title">
          {t.language}
        </h2>
        <LangSwitch />
      </section>

      <section className="panel" aria-labelledby="device-title">
        <h2 id="device-title">{t.deviceTitle}</h2>
        <p>{t.deviceText}</p>
        <div className="secret">
          <button
            type="button"
            className="reveal"
            aria-controls="device-secret"
            aria-label={shown ? t.hideSecret : t.showSecret}
            onClick={() => setShown(!shown)}
          >
            <Icon name={shown ? 'eyeOff' : 'eye'} /> {shown ? t.hide : t.show}
          </button>
          <div id="device-secret" className={shown ? 'secret-body' : 'secret-body is-hidden'} aria-hidden={!shown}>
            <QrCode text={shown && link ? link : HIDDEN_CODE} label={t.qrLabel} />
            <p className="qr-hint">{t.qrHint}</p>
            <p className="invite-url" id="device-url">
              {shown && link ? link : hiddenUrl()}
            </p>
          </div>
        </div>
        <p className="note">
          <Icon name="lock" /> {t.deviceWarning}
        </p>
        <LinkActions
          url={link}
          shareTitle={t.deviceTitle}
          onCopyFailed={() => {
            setShown(true);
            requestAnimationFrame(() => selectText('device-url'));
          }}
        />
        {linkFailed && (
          <p className="error" role="alert">
            {t.saveFailed}
          </p>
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
                yesBusy={t.resetting}
                no={t.noKeepAll}
                busy={reset.busy}
                failed={reset.failed}
                onYes={async () => {
                  if (await reset.save(resetAll)) go('/');
                }}
                onNo={() => setResetting(false)}
              />
            ) : (
              <button type="button" className="btn btn-danger-outline" onClick={() => setResetting(true)}>
                {t.resetData}
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
