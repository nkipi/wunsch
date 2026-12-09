import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import {
  claim,
  claimFor,
  createGroup,
  groupColor,
  groupsOf,
  leaveGroup,
  renameGroup,
  liveWishCount,
  personColor,
  sharesGroup,
  unclaim,
  useStore,
  type Person,
  wishesOf,
} from "../store";
import {
  Avatar,
  BackLink,
  Confirm,
  Icon,
  Link,
  LinkActions,
  SaveButton,
  SaveError,
  go,
  goNow,
  selectText,
  usePageColor,
  useSave,
  useT,
} from "../ui";
import { Art } from "../art";
import { Question } from "./Question";
import { WishBody, WishCard } from "./Wishes";
import { paleOf, tintOf } from "../palette";

export function GroupList() {
  const t = useT();
  const s = useStore();
  const groups = groupsOf(s, s.me!);
  // goNow: the name field gets focus, and the keyboard, during this tap. (#12)
  const newGroupButton = (
    <button type="button" className="btn btn-primary" onClick={() => goNow("/groups/new")}>
      <Icon name="plus" /> {t.newGroup}
    </button>
  );

  return (
    <main className="page">
      {groups.length === 0 ? (
        <>
          <h1>{t.groupsTitle}</h1>
          {/* Empty: the call to action lives inside the empty state. */}
          <div className="empty-state">
            <Art name="group" className="art art-sm" />
            <p className="empty">{t.noGroups}</p>
            {newGroupButton}
          </div>
        </>
      ) : (
        <>
          {/* The button sits beside the title; on phones under it, full width. (#12) */}
          <div className="list-head">
            <h1>{t.groupsTitle}</h1>
            {newGroupButton}
          </div>
          <ul className="cards">
            {groups.map((g) => (
              <li key={g.id}>
                <Link
                  to={`/groups/${g.id}`}
                  className="card card-link card-group"
                  style={{ "--group": groupColor(g) } as CSSProperties}
                >
                  <span className="card-body">
                    <span className="card-title">{g.name}</span>
                    <span className="card-meta">
                      {t.people(g.memberIds.length)}
                    </span>
                    <span className="avatar-row">
                      {g.memberIds
                        .slice(0, 6)
                        .map((m) =>
                          s.people[m] ? (
                            <Avatar key={m} person={s.people[m]} size="sm" />
                          ) : null,
                        )}
                    </span>
                  </span>
                  <Icon name="chevron" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

/** Creating a group: one question, its name, on a page of its own. (#12) */
export function NewGroup() {
  const t = useT();
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  const { busy, failed, save } = useSave();

  return (
    <Question
      stepKey="group"
      back={{ to: "/groups", label: t.groupsTitle }}
      question={t.groupQuestion}
      placeholder={t.groupExample}
      enterKeyHint="done"
      value={name}
      onChange={(v) => {
        setName(v);
        setMissing(false);
      }}
      error={missing ? t.groupMissing : null}
      button={t.createGroup}
      buttonIcon="plus"
      busy={busy}
      busyLabel={t.creating}
      failed={failed}
      onSubmit={async () => {
        if (!name.trim()) {
          setMissing(true);
          return;
        }
        await save(async () => {
          const id = await createGroup(name.trim());
          if (id) go(`/groups/${id}`);
        });
      }}
    />
  );
}

function inviteUrl(code: string) {
  return `${location.origin}${location.pathname}#/join/${code}`;
}

export function GroupDetail({ id }: { id: string }) {
  const t = useT();
  const s = useStore();
  const group = s.groups.find(
    (g) => g.id === id && g.memberIds.includes(s.me!),
  );
  const [leaving, setLeaving] = useState(false);
  const leave = useSave();
  // The whole group page takes the group's pale colour.
  usePageColor(group ? groupColor(group) : undefined);

  if (!group) {
    // Just left: the group is gone before we move on to the list; don't flash "not found".
    if (leaving) return null;
    return (
      <main className="page">
        <BackLink to="/groups" label={t.groupsTitle} />
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  const url = inviteUrl(group.code);
  const others = group.memberIds.filter((m) => m !== s.me);

  const invite = (
    <section className="panel" aria-labelledby="invite-title">
      <h2 id="invite-title">{t.inviteTitle}</h2>
      <p>{t.inviteText}</p>
      <p className="invite-url" id="invite-url">
        {url}
      </p>
      <LinkActions
        url={url}
        shareTitle={group.name}
        onCopyFailed={() => selectText("invite-url")}
      />
    </section>
  );

  return (
    <main className="page">
      <BackLink to="/groups" label={t.groupsTitle} />
      <GroupTitle groupId={group.id} name={group.name} />

      <ul className="cards">
        <li>
          <Link to="/wishes" className="card card-link card-person">
            <Avatar person={s.people[s.me!]} />
            <span className="card-body">
              <span className="card-title">
                {s.people[s.me!].name} <span className="tag">{t.you}</span>
              </span>
              <span className="card-meta">
                {t.wishCount(liveWishCount(s, s.me!))}
              </span>
            </span>
            <Icon name="chevron" />
          </Link>
        </li>
        {others.map((pid) => (
          <li key={pid}>
            <Link
              to={`/groups/${group.id}/people/${pid}`}
              className="card card-link card-person"
            >
              {s.people[pid] && <Avatar person={s.people[pid]} />}
              <span className="card-body">
                <span className="card-title">{s.people[pid]?.name}</span>
                <span className="card-meta">
                  {t.wishCount(liveWishCount(s, pid))}
                </span>
              </span>
              <Icon name="chevron" />
            </Link>
          </li>
        ))}
      </ul>
      {others.length === 0 && <p className="empty">{t.onlyYou}</p>}
      {invite}

      <div className="footer-actions">
        {leaving ? (
          <Confirm
            text={t.leaveConfirm}
            yes={t.yesLeave}
            yesIcon="logOut"
            yesBusy={t.leaving}
            no={t.noStay}
            busy={leave.busy}
            failed={leave.failed}
            onYes={async () => {
              if (await leave.save(() => leaveGroup(group.id))) go("/groups");
            }}
            onNo={() => setLeaving(false)}
          />
        ) : (
          <button
            type="button"
            className="btn btn-danger-outline"
            onClick={() => {
              leave.clearFailed();
              setLeaving(true);
            }}
          >
            <Icon name="logOut" /> {t.leaveGroup}
          </button>
        )}
      </div>
    </main>
  );
}

/**
 * The group's name, with a small pencil next to it. The pencil turns the
 * heading into a text field in the same place, so people rename the group
 * where they see its name. Enter saves, Escape cancels. (#27)
 */
function GroupTitle({ groupId, name }: { groupId: string; name: string }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [missing, setMissing] = useState(false);
  const { busy, failed, save, clearFailed } = useSave();
  const input = useRef<HTMLInputElement>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  // Focus goes back to the pencil after closing, not to the top of the page.
  const refocus = useRef(false);

  useEffect(() => {
    if (editing) input.current?.select();
    else if (refocus.current) {
      refocus.current = false;
      pencil.current?.focus();
    }
  }, [editing]);

  function open() {
    setValue(name);
    setMissing(false);
    clearFailed();
    setEditing(true);
  }

  function close() {
    refocus.current = true;
    setEditing(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setMissing(true);
      input.current?.focus();
      return;
    }
    if (value.trim() === name) return close();
    if (await save(() => renameGroup(groupId, value))) close();
  }

  if (!editing) {
    return (
      <div className="title-row">
        <h1>{name}</h1>
        <button
          ref={pencil}
          type="button"
          className="icon-btn"
          aria-label={`${t.renameGroup}: ${name}`}
          title={t.renameGroup}
          onClick={open}
        >
          <Icon name="pencil" />
        </button>
      </div>
    );
  }

  return (
    <form className="title-edit" onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor="group-name">
        {t.groupNameLabel}
      </label>
      <input
        ref={input}
        id="group-name"
        className="input input-title"
        value={value}
        maxLength={80}
        placeholder={t.groupPlaceholder}
        aria-invalid={missing}
        aria-describedby={missing ? "group-name-error" : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setMissing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) close();
        }}
      />
      {missing && (
        <p className="error" id="group-name-error">
          {t.groupMissing}
        </p>
      )}
      {/* Short form: the other choice first, the main action last, on the right. */}
      <div className="row">
        <button type="button" className="btn btn-secondary" onClick={close} disabled={busy}>
          {t.cancel}
        </button>
        <SaveButton type="submit" busy={busy} busyLabel={t.saving}>
          <Icon name="save" /> {t.saveName}
        </SaveButton>
      </div>
      {failed && <SaveError />}
    </form>
  );
}

export function PersonWishes({
  groupId,
  personId,
}: {
  groupId: string;
  personId: string;
}) {
  const t = useT();
  const s = useStore();
  const group = s.groups.find((g) => g.id === groupId);
  const person = s.people[personId];
  const meId = s.me!;
  // Opened from a group, so the page keeps that group's pale colour.
  usePageColor(group ? groupColor(group) : undefined);

  if (!group || !person || !sharesGroup(s, meId, personId)) {
    return (
      <main className="page">
        <BackLink to="/groups" label={t.groupsTitle} />
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  const list = wishesOf(s, personId);
  // A promised wish takes its giver's colour: "You're giving this" in your own, so it can't be
  // mistaken for someone else's, and "Paul is giving this" in Paul's. The card is the pale tint,
  // an empty photo place an even paler one. (#14)
  const giverColors = (giver: Person) => {
    const c = personColor(giver);
    return { "--giver": c, "--giver-tint": tintOf(c), "--giver-pale": paleOf(c) } as CSSProperties;
  };

  return (
    <main className="page">
      <BackLink to={`/groups/${group.id}`} label={group.name} />
      <div className="person-head">
        <Avatar person={person} size="lg" />
        <h1>{t.wishesOf(person.name)}</h1>
      </div>
      <p className="note">
        <Icon name="eyeOff" /> {t.claimNote(person.name)}
      </p>

      {list.length === 0 ? (
        <div className="empty-state">
          <Art name="gift" className="art art-sm" />
          <p className="empty">{t.memberNoWishes(person.name)}</p>
        </div>
      ) : (
        <ul className="cards">
          {list.map((w) => {
            // Only sent to me because I promised it: the owner got it, or deleted it.
            if (w.deleted || w.received) {
              return (
                <WishCard key={w.id} wish={w} className="card-deleted">
                  <WishBody wish={w} />
                  <LetGoButton wishId={w.id} title={w.title} ownerName={person.name} received={w.received} />
                </WishCard>
              );
            }
            const taken = claimFor(s, w, meId);
            const giver = taken?.giver ?? null;
            const mine = giver?.id === meId;
            return (
              <WishCard
                key={w.id}
                wish={w}
                className={`${taken && !mine ? "card-taken" : ""}${mine ? "card-mine" : ""}`}
                style={giver ? giverColors(giver) : undefined}
              >
                <WishBody wish={w} />
                {!taken && <ClaimButton wishId={w.id} />}
                {mine && <UnclaimButton wishId={w.id} me={giver} />}
                {taken && !mine && (
                  <span className="status">
                    {giver ? (
                      <>
                        <Avatar person={giver} size="sm" />{" "}
                        {t.otherGives(giver.name)}
                      </>
                    ) : (
                      t.taken
                    )}
                  </span>
                )}
              </WishCard>
            );
          })}
        </ul>
      )}
    </main>
  );
}

/** "I'll give this": waits for the server, and says so if it failed. */
function ClaimButton({ wishId }: { wishId: string }) {
  const t = useT();
  const { busy, failed, save } = useSave();
  return (
    <>
      <div className="row">
        <SaveButton busy={busy} busyLabel={t.saving} onClick={() => save(() => claim(wishId))}>
          <Icon name="gift" /> {t.claim}
        </SaveButton>
      </div>
      {failed && <SaveError />}
    </>
  );
}

/**
 * "Anna is giving this [You]", said like anyone else's promise, with "Undo"
 * to take it back. (#14)
 * It asks first: the giver may have bought the gift already, and once the
 * wish is free someone else could buy it too. (#23)
 */
function UnclaimButton({ wishId, me }: { wishId: string; me: Person }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { busy, failed, save, clearFailed } = useSave();
  return (
    <>
      <span className="status">
        <Avatar person={me} size="sm" /> {t.otherGives(me.name)} <span className="tag">{t.you}</span>
      </span>
      {/* Under who gives it, at the bottom of the card, like "I'll give this". */}
      {!asking && (
        <div className="row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              clearFailed();
              setAsking(true);
            }}
          >
            <Icon name="undo" /> {t.unclaim}
          </button>
        </div>
      )}
      {asking && (
        <Confirm
          text={t.unclaimConfirm}
          yes={t.yesUnclaim}
          yesIcon="undo"
          yesBusy={t.saving}
          no={t.noUnclaim}
          busy={busy}
          failed={failed}
          // Once it worked the card turns back into "I'll give this", so there is nothing to close.
          onYes={() => save(() => unclaim(wishId))}
          onNo={() => setAsking(false)}
        />
      )}
    </>
  );
}

/**
 * A wish the owner deleted, or marked as received, after you promised it. It
 * stays here so you know what happened to a gift you may have bought, until
 * you delete it too. (#23, #34)
 */
function LetGoButton({
  wishId,
  title,
  ownerName,
  received,
}: {
  wishId: string;
  title: string;
  ownerName: string;
  received: boolean;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { busy, failed, save, clearFailed } = useSave();
  return (
    <>
      <p className="status status-deleted">
        {received ? (
          <>
            <Icon name="gift" /> {t.ownerReceived(ownerName)}
          </>
        ) : (
          <>
            <Icon name="trash" /> {t.ownerDeleted(ownerName)}
          </>
        )}
      </p>
      {asking ? (
        <Confirm
          text={received ? t.deleteReceivedConfirm : t.deleteForMeConfirm}
          yes={t.yesDelete}
          yesIcon="trash"
          yesBusy={t.deleting}
          no={t.noKeep}
          busy={busy}
          failed={failed}
          // Deleting removes the card itself, so there is nothing to close.
          onYes={() => save(() => unclaim(wishId))}
          onNo={() => setAsking(false)}
        />
      ) : (
        <div className="row">
          <button
            type="button"
            className="btn btn-danger-outline"
            aria-label={`${t.delete}: ${title}`}
            onClick={() => {
              clearFailed();
              setAsking(true);
            }}
          >
            <Icon name="trash" /> {t.delete}
          </button>
        </div>
      )}
    </>
  );
}
