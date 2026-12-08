import { useState, type CSSProperties } from "react";
import {
  claim,
  claimFor,
  createGroup,
  groupColor,
  groupsOf,
  leaveGroup,
  liveWishCount,
  personColor,
  sharesGroup,
  unclaim,
  useStore,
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
  selectText,
  usePageColor,
  useSave,
  useT,
} from "../ui";
import { Art } from "../art";
import { InlineAdd } from "./InlineAdd";
import { WishBody } from "./Wishes";
import { tintOf } from "../palette";

export function GroupList() {
  const t = useT();
  const s = useStore();
  const groups = groupsOf(s, s.me!);
  const createForm = (
    <InlineAdd
      label={t.groupPlaceholder}
      placeholder={t.groupPlaceholder}
      button={t.createGroup}
      busyButton={t.creating}
      missing={t.groupMissing}
      onAdd={async (name) => {
        const id = await createGroup(name);
        if (id) go(`/groups/${id}`);
      }}
    />
  );

  return (
    <main className="page">
      <h1>{t.groupsTitle}</h1>
      {groups.length === 0 ? (
        // Empty: the create form lives inside the empty state.
        <div className="empty-state">
          <Art name="group" className="art art-sm" />
          <p className="empty">{t.noGroups}</p>
          {createForm}
        </div>
      ) : (
        <>
          {createForm}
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
      <h1>{group.name}</h1>

      <ul className="cards">
        <li>
          <Link to="/wishes" className="card card-link">
            <Avatar person={s.people[s.me!]} />
            <span className="card-body">
              <span className="card-title">
                {s.people[s.me!].name} <span className="tag">{t.you}</span>
              </span>
              <span className="card-meta">
                {t.wishCount(wishesOf(s, s.me!).length)}
              </span>
            </span>
            <Icon name="chevron" />
          </Link>
        </li>
        {others.map((pid) => (
          <li key={pid}>
            <Link
              to={`/groups/${group.id}/people/${pid}`}
              className="card card-link"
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
            {t.leaveGroup}
          </button>
        )}
      </div>
    </main>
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
  // "You're giving this" uses your own colour, so it can't be mistaken for someone else.
  const myColor = personColor(s.people[meId]);
  const myColors = { "--me": myColor, "--me-tint": tintOf(myColor) } as CSSProperties;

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
            if (w.deleted) {
              return (
                <li key={w.id} className="card card-deleted">
                  <WishBody wish={w} />
                  <LetGoButton wishId={w.id} title={w.title} ownerName={person.name} />
                </li>
              );
            }
            const taken = claimFor(s, w, meId);
            const giver = taken?.giver ?? null;
            const mine = giver?.id === meId;
            return (
              <li
                key={w.id}
                className={`card${taken && !mine ? " card-taken" : ""}${mine ? " card-mine" : ""}`}
                style={mine ? myColors : undefined}
              >
                <WishBody wish={w} />
                {!taken && <ClaimButton wishId={w.id} />}
                {mine && <UnclaimButton wishId={w.id} />}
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
              </li>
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
 * "You're giving this", with "Undo" to take the promise back.
 * It asks first: the giver may have bought the gift already, and once the
 * wish is free someone else could buy it too. (#23)
 */
function UnclaimButton({ wishId }: { wishId: string }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { busy, failed, save, clearFailed } = useSave();
  return (
    <>
      <div className="status-row">
        <span className="status status-mine">
          {/* One piece, so when it wraps the tick stays with the first word. */}
          <span className="status-label">
            <Icon name="check" /> {t.youGive}
          </span>
        </span>
        {!asking && (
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
        )}
      </div>
      {asking && (
        <Confirm
          text={t.unclaimConfirm}
          yes={t.yesUnclaim}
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
 * A wish the owner deleted after you promised it. It stays here so you know
 * what happened to a gift you may have bought, until you delete it too. (#23)
 */
function LetGoButton({ wishId, title, ownerName }: { wishId: string; title: string; ownerName: string }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const { busy, failed, save, clearFailed } = useSave();
  return (
    <>
      <p className="status status-deleted">
        <Icon name="trash" /> {t.ownerDeleted(ownerName)}
      </p>
      {asking ? (
        <Confirm
          text={t.deleteForMeConfirm}
          yes={t.yesDelete}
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
            {t.delete}
          </button>
        </div>
      )}
    </>
  );
}
