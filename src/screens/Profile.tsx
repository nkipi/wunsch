import { useState, type FormEvent } from 'react';
import { resetAll, setLang, setName, switchPerson, useStore } from '../store';
import { Avatar, Confirm, Icon, go, useT } from '../ui';

export function Profile() {
  const t = useT();
  const s = useStore();
  const current = s.people[s.me!];
  const [name, setValue] = useState(current.name);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resetting, setResetting] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      return;
    }
    setName(name);
    setSaved(true);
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
              {Object.values(s.people).map((p) => (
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
                  resetAll();
                  go('/');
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
