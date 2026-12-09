export type Lang = 'de' | 'en';

const en = {
  // Welcome
  heroTitle: 'Gift wishes, without the guesswork.',
  heroText: 'Keep your birthday and Christmas wishes in one place and share them with your family or friends.',
  makeList: 'Make my wish list',
  goToWishes: 'My wishes',
  homeLabel: 'Wunsch, home',

  // Name
  nameTitle: "What's your name?",
  nameHint: 'Family and friends will see this name.',
  namePlaceholder: 'Enter your name',
  nameMissing: 'Please enter your name.',
  joinGroup: 'Join group',
  invitedTo: (group: string) => `You're invited to “${group}”.`,

  // Navigation
  navWishes: 'Wishes',
  navGroups: 'Groups',
  navProfile: 'Profile',

  // Wishes
  myWishes: 'Wishes',
  wishMissing: 'Please enter a wish.',
  noWishes: 'Add the first thing you would love to receive.',
  secretNote: 'When someone gives you a gift from this list, you will not see it. The surprise stays safe.',
  edit: 'Edit',
  delete: 'Delete',
  deleteConfirm: 'Delete this wish?',
  yesDelete: 'Yes, delete',
  noKeep: 'No, keep',
  openLink: 'Open shop link',
  gotIt: 'Gift received',
  gotItConfirm: "Already got it? Then we'll take it off your list, so nobody gives it twice.",
  yesGotIt: 'Yes, got it',
  noNotYet: 'No, not yet',
  receivedTitle: 'Received',
  giftCount: (n: number) => (n === 1 ? '1\u00a0gift' : `${n}\u00a0gifts`),
  noReceived: 'No received gifts yet.',
  putBack: 'Put back on my list',
  deleteWish: 'Delete wish',

  // Edit wish
  editWish: 'Edit wish',
  back: 'Back',
  wishLabel: 'Wish',
  wishNamePlaceholder: 'Enter wish name',
  detailsLabel: 'Details',
  detailsMissing: 'Please add a few details, like colour or size, so others know what to buy.',
  newWish: 'New wish',
  detailsPlaceholder: 'Enter colour, size or anything helpful',
  linkLabel: 'Shop link (optional)',
  linkPlaceholder: 'Paste a shop link',
  saveChanges: 'Save changes',

  // Adding a wish or a group, one question at a time (#12)
  stepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  wishQuestion: 'What do you wish for?',
  wishExample: 'e.g. a warm scarf',
  continueDetails: 'Continue with details',
  // The question names the wish (in a chip between the two parts), so people
  // remember what they are describing.
  detailsQuestion: ['What should others know about', '?'] as [string, string],
  detailsExample: 'Colour, size or anything helpful',
  continueLink: 'Continue with link',
  linkQuestion: ['Where can', 'be bought?'] as [string, string],
  linkNote: 'You can also save without a link.',
  saveWish: 'Save wish',
  showWholeName: 'Show the whole name',
  showLess: 'Show less',
  newGroup: 'New group',
  groupQuestion: 'What is the group called?',
  groupExample: 'e.g. Family',

  // Groups
  groupsTitle: 'Groups',
  groupPlaceholder: 'Enter group name',
  groupMissing: 'Please enter a group name.',
  renameGroup: 'Rename group',
  groupNameLabel: 'Group name',
  cancel: 'Cancel',
  createGroup: 'Create group',
  noGroups: 'Create a group, then send the link to your family or friends.',
  people: (n: number) => (n === 1 ? '1\u00a0person' : `${n}\u00a0people`),

  // Group detail
  inviteTitle: 'Invite people',
  inviteText: 'Send this link. Anyone who opens it can join and see the wishes in this group.',
  copyLink: 'Copy link',
  shareLink: 'Share link',
  copied: 'Link copied',
  you: 'You',
  wishCount: (n: number) => (n === 1 ? '1\u00a0wish' : `${n}\u00a0wishes`),
  onlyYou: 'Only you so far. Send the link below to invite someone.',
  leaveGroup: 'Leave group',
  leaveConfirm: 'Leave this group? You can join again with the link.',
  yesLeave: 'Yes, leave',
  noStay: 'No, stay',

  // Member wishes
  wishesOf: (name: string) => `${name}'s wishes`,
  memberNoWishes: (name: string) => `${name} hasn't added any wishes yet.`,
  claim: "I'll give this",
  youGive: "You're giving this",
  unclaim: 'Undo',
  unclaimConfirm: 'Undo? Then someone else can give this.',
  yesUnclaim: 'Yes, undo',
  noUnclaim: "No, I'll give it",
  ownerDeleted: (name: string) => `${name} deleted this wish. You were going to give it.`,
  ownerReceived: (name: string) => `${name} got this gift. You were going to give it.`,
  deleteForMeConfirm: 'Delete it for you too? Then it is gone for good.',
  deleteReceivedConfirm: 'Delete it for you? Then it is gone from here.',
  otherGives: (name: string) => `${name} is giving this`,
  taken: 'Taken',
  claimNote: (name: string) => `${name} can't see who gives what.`,

  // Profile
  profileTitle: 'Profile',
  yourName: 'Your name',
  saved: 'Saved',
  closeMessage: 'Close message',
  language: 'Language',
  deviceNote: 'No password needed. This device remembers you.',
  deviceTitle: 'Use on another device',
  deviceText: 'Open your personal link on your phone, tablet or computer to see your wishes and groups there too.',
  qrHint: 'Point your phone camera at the code, or copy the link below.',
  qrLabel: 'QR code with your personal link',
  show: 'Show',
  hide: 'Hide',
  showSecret: 'Show QR code and link',
  hideSecret: 'Hide QR code and link',
  deviceWarning: 'Keep this link to yourself. Anyone who opens it can use Wunsch as you.',
  deviceLinkInvalid: 'This link does not work any more. Open Profile on your other device and copy a new one.',
  saveName: 'Save name',
  save: 'Save',
  newLinkMade: 'New link made. The old one no longer works.',
  devicesTitle: 'Your devices',
  devicesText: 'Lost a device? Sign it out here.',
  signedOutOne:
    'You signed out another device. If someone else could still have your link, make a new one. The old one will stop working. Your other active devices stay signed in.',
  signedOutMany:
    'You signed out other devices. If someone else could still have your link, make a new one. The old one will stop working. Your other active devices stay signed in.',
  newLink: 'Make a new link',
  thisDevice: 'This device',
  someDevice: 'A device',
  earlierDevices: 'Devices from before',
  lastUsed: (when: string) => `Last used ${when}`,
  notOpenedSince: (date: string) => `Not opened since ${date}`,
  signOut: 'Sign out',
  signOutConfirm: (device: string) => `Sign out ${device}? To use Wunsch there again, you'll need your link.`,
  signOutEarlierConfirm: (date: string) =>
    `Sign out every device you haven't opened Wunsch on since ${date}? They will need your link to come back.`,
  yesSignOut: 'Yes, sign out',
  noKeepDevice: 'No, keep it',
  noKeepDevices: 'No, keep them',
  signingOut: 'Signing out…',
  signedOutHere: 'You were signed out on this device. Open your link again to come back.',
  saveFailed: 'That did not work. Please check your internet connection and try again.',
  offline: "No internet connection. Your changes will be saved as soon as you're back online.",
  offlineLoading: "No internet connection. Wunsch will open as soon as you're back online.",

  // Prototype tools
  protoTitle: 'Prototype only',
  protoText: 'Try the app as someone else to check that claims stay secret.',
  viewAs: 'View as',
  resetData: 'Reset all data',
  resetConfirm: 'Delete everything and start again?',
  yesReset: 'Yes, reset',
  noKeepAll: 'No, keep everything',

  // While a save is running
  saving: 'Saving…',
  creating: 'Creating…',
  oneMoment: 'One moment…',
  deleting: 'Deleting…',
  leaving: 'Leaving…',
  resetting: 'Resetting…',

  // Join
  joinNotFound: 'This invite link is not valid. Ask for a new one.',
  joined: (group: string) => `You joined “${group}”.`,

  notFound: 'Page not found.',
  demoGroup: 'Demo family',
};

type Dict = typeof en;

const de: Dict = {
  heroTitle: 'Geschenkwünsche, ohne Rätselraten.',
  heroText: 'Sammle deine Geburtstags- und Weihnachtswünsche an einem Ort und teile sie mit Familie und Freunden.',
  makeList: 'Wunschliste anlegen',
  goToWishes: 'Meine Wünsche',
  homeLabel: 'Wunsch, Startseite',

  nameTitle: 'Wie heißt du?',
  nameHint: 'Diesen Namen sehen deine Familie und Freunde.',
  namePlaceholder: 'Gib deinen Namen ein',
  nameMissing: 'Bitte gib deinen Namen ein.',
  joinGroup: 'Gruppe beitreten',
  invitedTo: (group) => `Du bist zu „${group}“ eingeladen.`,

  navWishes: 'Wünsche',
  navGroups: 'Gruppen',
  navProfile: 'Profil',

  myWishes: 'Wünsche',
  wishMissing: 'Bitte gib einen Wunsch ein.',
  noWishes: 'Füge das Erste hinzu, worüber du dich freuen würdest.',
  secretNote: 'Wenn jemand dir etwas von dieser Liste schenkt, siehst du es nicht. Die Überraschung bleibt sicher.',
  edit: 'Bearbeiten',
  delete: 'Löschen',
  deleteConfirm: 'Diesen Wunsch löschen?',
  yesDelete: 'Ja, löschen',
  noKeep: 'Nein, behalten',
  openLink: 'Shop-Link öffnen',
  gotIt: 'Geschenk bekommen',
  gotItConfirm: 'Schon bekommen? Dann nehmen wir den Wunsch von deiner Liste, damit ihn niemand doppelt schenkt.',
  yesGotIt: 'Ja, bekommen',
  noNotYet: 'Nein, noch nicht',
  receivedTitle: 'Bekommen',
  giftCount: (n) => (n === 1 ? '1\u00a0Geschenk' : `${n}\u00a0Geschenke`),
  noReceived: 'Noch keine bekommenen Geschenke.',
  putBack: 'Zurück auf meine Liste',
  deleteWish: 'Wunsch löschen',

  editWish: 'Wunsch bearbeiten',
  back: 'Zurück',
  wishLabel: 'Wunsch',
  wishNamePlaceholder: 'Gib den Wunsch ein',
  detailsLabel: 'Details',
  detailsMissing: 'Bitte gib ein paar Details an, z. B. Farbe oder Größe, damit andere wissen, was sie kaufen sollen.',
  newWish: 'Neuer Wunsch',
  detailsPlaceholder: 'Gib Farbe, Größe oder Hilfreiches ein',
  linkLabel: 'Shop-Link (optional)',
  linkPlaceholder: 'Füge einen Shop-Link ein',
  saveChanges: 'Änderungen speichern',

  stepOf: (n, total) => `Schritt ${n} von ${total}`,
  wishQuestion: 'Was wünschst du dir?',
  wishExample: 'z.\u00a0B. ein warmer Schal',
  continueDetails: 'Weiter mit Details',
  detailsQuestion: ['Was sollten andere über', 'wissen?'],
  detailsExample: 'Farbe, Größe oder was sonst hilft',
  continueLink: 'Weiter mit Link',
  linkQuestion: ['Wo gibt es', '?'],
  linkNote: 'Du kannst auch ohne Link speichern.',
  saveWish: 'Wunsch speichern',
  showWholeName: 'Ganzen Namen zeigen',
  showLess: 'Weniger zeigen',
  newGroup: 'Neue Gruppe',
  groupQuestion: 'Wie heißt die Gruppe?',
  groupExample: 'z.\u00a0B. Familie',

  groupsTitle: 'Gruppen',
  groupPlaceholder: 'Gib einen Gruppennamen ein',
  groupMissing: 'Bitte gib einen Gruppennamen ein.',
  renameGroup: 'Gruppe umbenennen',
  groupNameLabel: 'Gruppenname',
  cancel: 'Abbrechen',
  createGroup: 'Gruppe erstellen',
  noGroups: 'Erstelle eine Gruppe und schicke den Link an Familie oder Freunde.',
  people: (n) => (n === 1 ? '1\u00a0Person' : `${n}\u00a0Personen`),

  inviteTitle: 'Leute einladen',
  inviteText: 'Schicke diesen Link. Wer ihn öffnet, kann beitreten und die Wünsche in dieser Gruppe sehen.',
  copyLink: 'Link kopieren',
  shareLink: 'Link teilen',
  copied: 'Link kopiert',
  you: 'Du',
  wishCount: (n) => (n === 1 ? '1\u00a0Wunsch' : `${n}\u00a0Wünsche`),
  onlyYou: 'Bisher nur du. Schicke den Link unten, um jemanden einzuladen.',
  leaveGroup: 'Gruppe verlassen',
  leaveConfirm: 'Diese Gruppe verlassen? Mit dem Link kannst du wieder beitreten.',
  yesLeave: 'Ja, verlassen',
  noStay: 'Nein, bleiben',

  wishesOf: (name) => `Wünsche von ${name}`,
  memberNoWishes: (name) => `${name} hat noch keine Wünsche hinzugefügt.`,
  claim: 'Das schenke ich',
  youGive: 'Das schenkst du',
  unclaim: 'Rückgängig',
  unclaimConfirm: 'Rückgängig machen? Dann kann jemand anderes das schenken.',
  yesUnclaim: 'Ja, rückgängig',
  noUnclaim: 'Nein, ich schenke es',
  ownerDeleted: (name) => `${name} hat diesen Wunsch gelöscht. Du wolltest das schenken.`,
  ownerReceived: (name) => `${name} hat das schon bekommen. Du wolltest das schenken.`,
  deleteForMeConfirm: 'Auch für dich löschen? Dann ist er für immer weg.',
  deleteReceivedConfirm: 'Für dich löschen? Dann ist er hier weg.',
  otherGives: (name) => `${name} schenkt das`,
  taken: 'Vergeben',
  claimNote: (name) => `${name} sieht nicht, wer was schenkt.`,

  profileTitle: 'Profil',
  yourName: 'Dein Name',
  saved: 'Gespeichert',
  closeMessage: 'Meldung schließen',
  language: 'Sprache',
  deviceNote: 'Kein Passwort nötig. Dieses Gerät merkt sich dich.',
  deviceTitle: 'Auf einem anderen Gerät nutzen',
  deviceText: 'Öffne deinen persönlichen Link auf Handy, Tablet oder Computer, um deine Wünsche und Gruppen auch dort zu sehen.',
  qrHint: 'Halte die Handykamera auf den Code oder kopiere den Link darunter.',
  qrLabel: 'QR-Code mit deinem persönlichen Link',
  show: 'Einblenden',
  hide: 'Ausblenden',
  showSecret: 'QR-Code und Link einblenden',
  hideSecret: 'QR-Code und Link ausblenden',
  deviceWarning: 'Behalte diesen Link für dich. Wer ihn öffnet, kann Wunsch in deinem Namen nutzen.',
  deviceLinkInvalid: 'Dieser Link funktioniert nicht mehr. Öffne das Profil auf deinem anderen Gerät und kopiere einen neuen.',
  saveName: 'Namen speichern',
  save: 'Speichern',
  newLinkMade: 'Neuer Link erstellt. Der alte funktioniert nicht mehr.',
  devicesTitle: 'Deine Geräte',
  devicesText: 'Gerät verloren? Melde es hier ab.',
  signedOutOne:
    'Du hast ein anderes Gerät abgemeldet. Falls noch jemand deinen Link haben könnte, erstelle einen neuen. Der alte funktioniert dann nicht mehr. Deine anderen aktiven Geräte bleiben angemeldet.',
  signedOutMany:
    'Du hast andere Geräte abgemeldet. Falls noch jemand deinen Link haben könnte, erstelle einen neuen. Der alte funktioniert dann nicht mehr. Deine anderen aktiven Geräte bleiben angemeldet.',
  newLink: 'Neuen Link erstellen',
  thisDevice: 'Dieses Gerät',
  someDevice: 'Ein Gerät',
  earlierDevices: 'Geräte von früher',
  lastUsed: (when) => `Zuletzt benutzt: ${when}`,
  notOpenedSince: (date) => `Seit dem ${date} nicht geöffnet`,
  signOut: 'Abmelden',
  signOutConfirm: (device) => `${device} abmelden? Um Wunsch dort wieder zu nutzen, brauchst du deinen Link.`,
  signOutEarlierConfirm: (date) =>
    `Alle Geräte abmelden, auf denen du Wunsch seit dem ${date} nicht geöffnet hast? Sie brauchen dann deinen Link, um zurückzukommen.`,
  yesSignOut: 'Ja, abmelden',
  noKeepDevice: 'Nein, behalten',
  noKeepDevices: 'Nein, behalten',
  signingOut: 'Wird abgemeldet…',
  signedOutHere: 'Du wurdest auf diesem Gerät abgemeldet. Öffne deinen Link noch einmal, um zurückzukommen.',
  saveFailed: 'Das hat nicht geklappt. Bitte prüfe deine Internetverbindung und versuche es noch einmal.',
  offline: 'Keine Internetverbindung. Deine Änderungen werden gespeichert, sobald du wieder online bist.',
  offlineLoading: 'Keine Internetverbindung. Wunsch öffnet sich, sobald du wieder online bist.',

  protoTitle: 'Nur im Prototyp',
  protoText: 'Probiere die App als jemand anderes aus, um zu prüfen, dass Geschenke geheim bleiben.',
  viewAs: 'Ansehen als',
  resetData: 'Alle Daten zurücksetzen',
  resetConfirm: 'Alles löschen und neu anfangen?',
  yesReset: 'Ja, zurücksetzen',
  noKeepAll: 'Nein, alles behalten',

  saving: 'Wird gespeichert…',
  creating: 'Wird erstellt…',
  oneMoment: 'Einen Moment…',
  deleting: 'Wird gelöscht…',
  leaving: 'Wird verlassen…',
  resetting: 'Wird zurückgesetzt…',

  joinNotFound: 'Dieser Einladungslink ist ungültig. Bitte frag nach einem neuen.',
  joined: (group) => `Du bist „${group}“ beigetreten.`,

  notFound: 'Seite nicht gefunden.',
  demoGroup: 'Demo-Familie',
};

export const dictionaries: Record<Lang, Dict> = { en, de };
export type { Dict };

/** Used when none of the browser's languages is one we have. */
export const FALLBACK_LANG: Lang = 'en';

/**
 * The first language in the browser's list that we support, comparing only
 * the main part (`de-AT` counts as `de`).
 */
export function detectLang(
  languages: readonly string[] = typeof navigator === 'undefined'
    ? []
    : navigator.languages?.length
      ? navigator.languages
      : [navigator.language],
): Lang {
  for (const l of languages) {
    const main = (l ?? '').toLowerCase().split('-')[0];
    if (main === 'de' || main === 'en') return main;
  }
  return FALLBACK_LANG;
}

export const isLang = (l: unknown): l is Lang => l === 'de' || l === 'en';
