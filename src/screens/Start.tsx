import { useState, type FormEvent } from 'react';
import { groupByCode, joinGroup, setName, useStore } from '../store';
import { Art } from '../art';
import { Icon, go, useT } from '../ui';

export function Welcome() {
  const t = useT();
  return (
    <main className="page hero">
      <h1 className="display">{t.heroTitle}</h1>
      <p className="lead">{t.heroText}</p>
      <button type="button" className="btn btn-primary" onClick={() => go('/name')}>
        {t.getStarted} <Icon name="arrowRight" />
      </button>
      <Art name="friends" className="hero-art" />
    </main>
  );
}

/** First step for everyone. With an invite code it joins that group right after. */
export function NameStep({ inviteCode }: { inviteCode?: string }) {
  const t = useT();
  const s = useStore();
  const [name, setValue] = useState('');
  const [error, setError] = useState(false);
  const invite = inviteCode ? groupByCode(s, inviteCode) : null;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      return;
    }
    setName(name);
    if (invite) {
      joinGroup(invite.code);
      go(`/groups/${invite.id}`);
    } else {
      go('/wishes');
    }
  }

  return (
    <main className="page narrow">
      <Art name="personCoffee" className="art art-sm art-left" />
      {invite && <p className="invite-banner">{t.invitedTo(invite.name)}</p>}
      <form onSubmit={submit} noValidate>
        <h1 id="name-title">{t.nameTitle}</h1>
        <p className="lead" id="name-hint">
          {t.nameHint}
        </p>
        <input
          className="input"
          autoFocus
          autoComplete="given-name"
          aria-labelledby="name-title"
          aria-describedby={error ? 'name-hint name-error' : 'name-hint'}
          aria-invalid={error}
          placeholder={t.namePlaceholder}
          value={name}
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
        />
        {error && (
          <p className="error" id="name-error">
            {t.nameMissing}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block">
          {t.continue} <Icon name="arrowRight" />
        </button>
      </form>
    </main>
  );
}
