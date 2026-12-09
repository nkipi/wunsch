import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { joinGroup, signInWithLinkCode, signInWithToken, useInvite, useStore } from './store';
import { Icon, LangSwitch, Link, Logo, OfflineBanner, RouteProvider, SaveError, go, useOffline, useT } from './ui';
import { NameStep, Welcome } from './screens/Start';
import { EditWish, MyWishes, NewWish, ReceivedWishes } from './screens/Wishes';
import { GroupDetail, GroupList, NewGroup, PersonWishes } from './screens/Groups';
import { Profile } from './screens/Profile';
import { Art } from './art';

function parseHash(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

export function Redirect({ to }: { to: string }) {
  useEffect(() => go(to), [to]);
  return null;
}

function JoinExisting({ code }: { code: string }) {
  const t = useT();
  const invite = useInvite(code);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (invite) {
      joinGroup(code)
        .then((id) => id && go(`/groups/${id}`))
        .catch(() => setFailed(true));
    }
  }, [code, invite]);
  if (failed) {
    return (
      <main className="page">
        <SaveError />
      </main>
    );
  }
  if (invite !== null) return null;
  return (
    <main className="page">
      <p className="empty">{t.joinNotFound}</p>
    </main>
  );
}

function Nav({ active }: { active: string }) {
  const t = useT();
  const bar = useRef<HTMLElement>(null);
  // The bar's real height, which grows with the person's text size, for things
  // that have to stop at its top edge (the screen-edge glow, #12).
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const root = document.documentElement.style;
    const measure = () => root.setProperty('--tabbar-h', `${el.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.removeProperty('--tabbar-h');
    };
  }, []);
  const items = [
    { key: 'wishes', icon: 'gift', label: t.navWishes },
    { key: 'groups', icon: 'users', label: t.navGroups },
    { key: 'profile', icon: 'user', label: t.navProfile },
  ];
  return (
    <nav ref={bar} className="tabbar" aria-label="Main">
      {items.map((i) => (
        <Link key={i.key} to={`/${i.key}`} className="tab">
          <span aria-current={active === i.key ? 'page' : undefined} className="tab-inner">
            <Icon name={i.icon} />
            {i.label}
          </span>
        </Link>
      ))}
    </nav>
  );
}

/** Opened from a "use on another device" link: sign this device in, then go home. */
function DeviceSignIn({ code, token }: { code?: string; token?: string }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const signIn = code ? signInWithLinkCode(code) : signInWithToken(token ?? '');
    signIn.then((ok) => (ok ? go('/wishes') : setFailed(true))).catch(() => setFailed(true));
  }, [code, token]);
  if (!failed) return null;
  return (
    <main className="page">
      <p className="empty">{t.deviceLinkInvalid}</p>
    </main>
  );
}

export default function App() {
  const s = useStore();
  const t = useT();
  const [route, setRoute] = useState(parseHash);
  const offline = useOffline();

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const [section, a, b, c] = route;
  const signedIn = !!s.me && !!s.people[s.me];

  let screen: React.ReactNode;
  let showNav = signedIn;

  if (!s.ready) {
    // Waiting for the first answer from the server: blank, unless it can't come.
    showNav = false;
    screen = offline ? (
      <main className="page page-center">
        <Art name="noInternet" />
        <p className="empty" role="status">
          {t.offlineLoading}
        </p>
      </main>
    ) : null;
  } else if (section === 'd' && a) {
    showNav = false;
    screen = <DeviceSignIn key={a} code={a} />;
  } else if (section === 'device' && a) {
    showNav = false;
    screen = <DeviceSignIn key={a} token={a} />;
  } else if (!signedIn) {
    showNav = false;
    if (section === 'join' && a) screen = <NameStep inviteCode={a} />;
    else if (section === 'name') screen = <NameStep />;
    else screen = <Welcome />;
  } else if (!section) {
    // Landing page via the logo; signed-in people keep the bottom navigation.
    screen = <Welcome />;
  } else if (section === 'name') {
    screen = <Redirect to="/wishes" />;
  } else if (section === 'join' && a) {
    screen = <JoinExisting code={a} />;
  } else if (section === 'wishes') {
    screen =
      a === 'new' ? <NewWish /> : a === 'received' ? <ReceivedWishes /> : a ? <EditWish key={a} id={a} /> : <MyWishes />;
  } else if (section === 'groups') {
    if (a && b === 'people' && c) {
      screen = c === s.me ? <Redirect to="/wishes" /> : <PersonWishes groupId={a} personId={c} />;
    } else if (a === 'new') {
      screen = <NewGroup />;
    } else screen = a ? <GroupDetail key={a} id={a} /> : <GroupList />;
  } else if (section === 'profile') {
    screen = <Profile key={s.me} />;
  } else {
    screen = (
      <main className="page">
        <p className="empty">{t.notFound}</p>
      </main>
    );
  }

  return (
    <RouteProvider value={route}>
      {/* Before the first answer, the offline message is the page itself (above). */}
      {s.ready && <OfflineBanner />}
      {/* Only before sign-in (landing, name and join screens): signed-in screens have the
          bottom bar instead, and the language switch lives in Profile. */}
      {(s.ready || offline) && !showNav && (
        <header className="topbar">
          <Logo />
          <LangSwitch compact />
        </header>
      )}
      <div className={showNav ? 'content with-nav' : 'content'}>{screen}</div>
      {showNav && <Nav active={section ?? ''} />}
    </RouteProvider>
  );
}
