import { useState, type CSSProperties, type FormEvent } from 'react';
import { joinGroup, setName, useInvite, useSignedOut, useStore } from '../store';
import { Art } from '../art';
import { Icon, SaveButton, SaveError, go, usePageColor, useSave, useT } from '../ui';
import { groupShade } from '../palette';

export function Welcome() {
  const t = useT();
  const signedIn = !!useStore().me;
  const signedOut = useSignedOut();
  return (
    <main className="page hero">
      {signedOut && !signedIn && (
        <p className="notice" role="status">
          {t.signedOutHere}
        </p>
      )}
      <h1 className="display">{t.heroTitle}</h1>
      <p className="lead">{t.heroText}</p>
      <button type="button" className="btn btn-primary" onClick={() => go(signedIn ? '/wishes' : '/name')}>
        {signedIn ? t.goToWishes : t.makeList} <Icon name="arrowRight" />
      </button>
      <Art name="friends" className="hero-art" />
    </main>
  );
}

/** First step for everyone. With an invite code it joins that group right after. */
export function NameStep({ inviteCode }: { inviteCode?: string }) {
  const t = useT();
  const [name, setValue] = useState('');
  const [error, setError] = useState(false);
  const { busy, failed, save } = useSave();
  const invite = useInvite(inviteCode);
  // An invite is shown in the group's pale colour; the chip on top uses a stronger shade to stay readable.
  usePageColor(invite ? groupShade(invite.color, invite.id) : undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(true);
      return;
    }
    await save(async () => {
      await setName(name);
      const groupId = invite ? await joinGroup(invite.code) : null;
      go(groupId ? `/groups/${groupId}` : '/wishes');
    });
  }

  return (
    <main className="page">
      {invite && (
        <p className="invite-banner" style={{ "--chip": groupShade(invite.color, invite.id, 300) } as CSSProperties}>
          {t.invitedTo(invite.name)}
        </p>
      )}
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
        {failed && <SaveError />}
        <SaveButton type="submit" className="btn btn-primary btn-block" busy={busy} busyLabel={t.oneMoment}>
          {invite ? t.joinGroup : t.makeList} <Icon name="arrowRight" />
        </SaveButton>
      </form>
    </main>
  );
}
