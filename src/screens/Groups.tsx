import { useState, type CSSProperties } from "react";
import {
  claim,
  claimFor,
  createGroup,
  groupColor,
  groupsOf,
  leaveGroup,
  personColor,
  sharesGroup,
  unclaim,
  useStore,
  wishesOf,
} from "../store";
import { Avatar, BackLink, Confirm, Icon, Link, go, usePageColor, useT } from "../ui";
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
      button={t.create}
      missing={t.groupMissing}
      onAdd={(name) => {
        createGroup(name).then((id) => id && go(`/groups/${id}`));
      }}
    />
  );

  return (
    <main className="page">
      <h1>{t.groupsTitle}</h1>
      {groups.length === 0 ? (
        // Empty: the create form lives inside the empty state.
        <div className="empty-state">
          <Art name="womanAfro" />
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
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // The whole group page takes the group's pale colour.
  usePageColor(group ? groupColor(group) : undefined);

  if (!group) {
    return (
      <main className="page">
        <BackLink to="/groups" label={t.groupsTitle} />
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  const url = inviteUrl(group.code);
  const canShare = typeof navigator.share === "function";
  const others = group.memberIds.filter((m) => m !== s.me);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* fall back to selecting the visible link */
      const el = document.getElementById("invite-url");
      if (el) window.getSelection()?.selectAllChildren(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 4000);
  }

  const invite = (
    <section className="panel" aria-labelledby="invite-title">
      <h2 id="invite-title">{t.inviteTitle}</h2>
      <p>{t.inviteText}</p>
      <p className="invite-url" id="invite-url">
        {url}
      </p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={copy}>
          <Icon name={copied ? "check" : "copy"} />{" "}
          {copied ? t.copied : t.copyLink}
        </button>
        {canShare && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              navigator.share({ title: group.name, url }).catch(() => {})
            }
          >
            <Icon name="share" /> {t.shareLink}
          </button>
        )}
      </div>
      <span className="sr-only" aria-live="polite">
        {copied ? t.copied : ""}
      </span>
    </section>
  );

  return (
    <main className="page">
      <BackLink to="/groups" label={t.groupsTitle} />
      <h1>{group.name}</h1>


      <h2>{t.membersTitle}</h2>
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
                  {t.wishCount(wishesOf(s, pid).length)}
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
            no={t.keep}
            onYes={() => {
              go("/groups");
              leaveGroup(group.id);
            }}
            onNo={() => setLeaving(false)}
          />
        ) : (
          <button
            type="button"
            className="btn btn-quiet btn-danger"
            onClick={() => setLeaving(true)}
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
            const giver = claimFor(s, w, meId);
            const mine = giver?.id === meId;
            return (
              <li
                key={w.id}
                className={`card${giver && !mine ? " card-taken" : ""}${mine ? " card-mine" : ""}`}
                style={mine ? myColors : undefined}
              >
                <WishBody wish={w} />
                {!giver && (
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => claim(w.id)}
                    >
                      <Icon name="gift" /> {t.claim}
                    </button>
                  </div>
                )}
                {mine && (
                  <div className="status-row">
                    <span className="status status-mine">
                      <Icon name="check" /> {t.youGive}
                    </span>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => unclaim(w.id)}
                    >
                      {t.undo}
                    </button>
                  </div>
                )}
                {giver && !mine && (
                  <span className="status">
                    <Avatar person={giver} size="sm" />{" "}
                    {t.otherGives(giver.name)}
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
