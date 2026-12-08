import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  deviceLink,
  makeNewDeviceLink,
  resetAll,
  setName,
  signOutDevice,
  switchPerson,
  useDevices,
  useStore,
  useSwitchable,
  type Device,
} from '../store';
import { Avatar, Confirm, Done, Icon, LangSwitch, LinkActions, SaveButton, SaveError, go, selectText, useSave, useT } from '../ui';
import { QrCode } from '../qr';
import { dayAndMonth, timeAgo } from '../device';
import type { Lang } from '../i18n';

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
  const nameId = useId();
  const nameErrId = useId();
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
        <label className="section-title" htmlFor={nameId}>
          {t.yourName}
        </label>
        {/* One field and its button: side by side, stacked on phones. */}
        <div className="input-row">
          <input
            id={nameId}
            className="input"
            placeholder={t.namePlaceholder}
            aria-invalid={error}
            aria-describedby={error ? nameErrId : undefined}
            value={name}
            onChange={(e) => {
              setValue(e.target.value);
              setError(false);
              setSaved(false);
            }}
          />
          <SaveButton type="submit" busy={naming.busy} busyLabel={t.saving}>
            <Icon name="save" /> {t.save}
          </SaveButton>
        </div>
        {error && (
          <p className="error" id={nameErrId}>
            {t.nameMissing}
          </p>
        )}
        {naming.failed && <SaveError />}
        <div className="saved-below">
          <Done text={saved ? t.saved : null} onClose={() => setSaved(false)} />
        </div>
      </form>

      <section className="section" aria-labelledby="lang-title">
        <h2 className="section-title" id="lang-title">
          {t.language}
        </h2>
        <LangSwitch />
      </section>

      {/* A section like the others on this page, not a bordered card. */}
      <section className="section" aria-labelledby="device-title">
        <h2 className="section-title" id="device-title">
          {t.deviceTitle}
        </h2>
        <p className="section-text">{t.deviceText}</p>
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
          {/* Outside the blur: Copy and Share work while the link is hidden. */}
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
        </div>
        <p className="note">
          <Icon name="eyeOff" /> {t.deviceWarning}
        </p>
      </section>

      <Devices
        lang={s.lang}
        onNewLink={(url) => {
          setLink(url);
          setLinkFailed(false);
        }}
      />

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
                yesIcon="trash"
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
                <Icon name="trash" /> {t.resetData}
              </button>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

/**
 * Profile → Your devices: every device the person is signed in on, with a
 * Sign out for each one but this. After a sign-out it offers a new link, in
 * case someone still has the old one. (#1)
 */
function Devices({
  lang,
  onNewLink,
}: {
  lang: Lang;
  onNewLink: (url: string) => void;
}) {
  const t = useT();
  const devices = useDevices();
  /** Devices signed out on this visit: none, one, or more (devices from before count as more). */
  const [signedOut, setSignedOut] = useState<'none' | 'one' | 'many'>('none');
  const [newLinkMade, setNewLinkMade] = useState(false);
  const rotate = useSave();
  if (!devices) return null;
  const now = Date.now();
  return (
    <section className="section" aria-labelledby="devices-title">
      <h2 className="section-title" id="devices-title">
        {t.devicesTitle}
      </h2>
      <p className="section-text">{t.devicesText}</p>
      <ul className="devices">
        {devices.map((d) => (
          <DeviceRow
            key={d.id}
            device={d}
            lang={lang}
            now={now}
            onSignedOut={() => {
              setNewLinkMade(false);
              rotate.clearFailed();
              setSignedOut((before) => (before === 'none' && !d.earlier ? 'one' : 'many'));
            }}
          />
        ))}
      </ul>
      {/* After a sign-out: the device may still have the link. One white box that
          stays until a new link is made; no second question. (#1) */}
      {signedOut !== 'none' && (
        <div className="after-sign-out" role="status">
          <p>{signedOut === 'one' ? t.signedOutOne : t.signedOutMany}</p>
          {rotate.failed && <SaveError />}
          <SaveButton
            className="btn btn-secondary"
            busy={rotate.busy}
            busyLabel={t.creating}
            onClick={async () => {
              let url = '';
              const ok = await rotate.save(async () => {
                url = await makeNewDeviceLink();
              });
              if (!ok) return;
              onNewLink(url);
              setSignedOut('none');
              setNewLinkMade(true);
            }}
          >
            <Icon name="refresh" /> {t.newLink}
          </SaveButton>
        </div>
      )}
      <div className="new-link-done">
        <Done text={newLinkMade ? t.newLinkMade : null} onClose={() => setNewLinkMade(false)} />
      </div>
    </section>
  );
}

function DeviceRow({
  device: d,
  lang,
  now,
  onSignedOut,
}: {
  device: Device;
  lang: Lang;
  now: number;
  /** Called once the device is signed out. */
  onSignedOut: () => void;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const out = useSave();
  const name = d.earlier ? t.earlierDevices : (d.label ?? t.someDevice);
  // Devices from before stand for the ones not opened since the update made this row.
  const since = dayAndMonth(d.createdAt, lang);
  return (
    <li className="device">
      <div className="device-row">
        <div className="device-info">
          {/* The tag sits beside the name, and goes under it only when there is no room. */}
          <span className="device-title">
            <span className="device-name">{name}</span>
            {d.current && <span className="tag">{t.thisDevice}</span>}
          </span>
          {!d.current && (
            <span className="device-meta">
              {d.earlier ? t.notOpenedSince(since) : t.lastUsed(timeAgo(d.lastUsedAt, now, lang))}
            </span>
          )}
        </div>
        {!d.current && !asking && (
          <button type="button" className="btn btn-danger-outline" onClick={() => setAsking(true)}>
            <Icon name="logOut" /> {t.signOut}
          </button>
        )}
      </div>
      {asking && (
        <Confirm
          text={d.earlier ? t.signOutEarlierConfirm(since) : t.signOutConfirm(name)}
          yes={t.yesSignOut}
          yesIcon="logOut"
          yesBusy={t.signingOut}
          no={d.earlier ? t.noKeepDevices : t.noKeepDevice}
          busy={out.busy}
          failed={out.failed}
          onYes={async () => {
            if (await out.save(() => signOutDevice(d.id))) onSignedOut();
          }}
          onNo={() => setAsking(false)}
        />
      )}
    </li>
  );
}
