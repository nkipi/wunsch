# Design decisions

What we decided about how Wunsch looks, reads and behaves, and why. Add to this
page when a decision is made, and change it when one is reversed, so the next
change starts from what we already know. Colours have their own page:
[colors.md](colors.md).

The numbers in brackets are GitHub issues.

## Who it is for

Families and friends, with people over 50 in mind. Most of the decisions below
follow from that.

- **16px text, the browser default, and 56px tall buttons**, with darker
  helper text (neutral 700) than usual. Many older people enlarge text on
  their phone, and that multiplies every size we set: at 130%, our earlier
  18px text was 23px and 50px titles became 65px, filling the first screen.
  So the text starts at the default and grows with their own setting. We
  never shrink text to undo it. The bigger tap areas, darker text and
  contrast are what we do for them on top.
- One catch: Safari on the iPhone ignores the text size in iPhone Settings.
  People there enlarge with Safari's aA page zoom, which works the same way.
- **Headings stay only moderately bigger than the text**: page titles 28px
  on phones and up to 35px on wide screens, section headings 20px, wish and
  group names 19px.
- Tap areas are at least 44×44px, with visible focus, and real `<button>`s.
- An icon that is not obvious on its own (an eye, for example) gets a word next
  to it. (#16)
- German and English. The app starts in the first supported language in the
  browser's list, falls back to English, and remembers the choice on the person,
  on all their devices. (#9, #10)
- No passwords. People enter a name; a personal link or QR code moves them to
  another device.

## Layout

- **One 680px column** on every screen.
- **The same space under every page title**: 1.5rem (24px, `--title-gap`)
  before the content (*Wishes* and *New wish*, *Groups* and the create field, a
  group's name and its first member). A short intro under the title belongs to
  it and stays close. This used to depend on the screen and its width (9 to
  25px). (#27)
- **Phones narrower than 360px scale the page down** instead of squeezing it:
  they lay it out at 360px and shrink it to fit (on a 320px phone everything
  is 11% smaller; buttons stay above 44px). This goes by the phone's screen,
  not the window, so someone who zoomed in or made text bigger keeps it, and
  the narrow-screen rules below still apply to them. (`index.html`, #41)
- Checked at 320, 375, 390, 768 and 1280px in both languages, with nothing
  overflowing sideways.
- **German words are never hyphenated.** Headings wrap in balanced lines; the
  welcome headline is sized so "Geschenkwünsche," fits on one line. Names and wish
  titles never break.
- The **top bar** (logo and DE / EN) is only on the landing page, the name step
  and the join screen. Signed-in screens have the bottom navigation only, and the
  language switch is in Profile. (#18)
- **On phones up to 480px, every button is full width**, and buttons side by side
  stack, in the same order. A label too long for its button (German, in a
  question inside a card, at 320px) wraps onto two balanced lines rather than
  running out of the button. This is set once in the base styles, so new buttons
  get it too. (#21)
- **Narrower than 340px** (small phones, or large zoom), a person's card on the
  group page stacks: the avatar on top, the name and wish count under it, the
  arrow still on the right. A count never breaks between number and word
  ("1 Wunsch"). (#27)
- Things stay where they are: the group page always lists people first and the
  invite below, even when you are the only member.

## Buttons and actions

### Colour means something

- **Yellow with a hard shadow is only for actions.** Nothing that is merely
  selected or decorative is yellow. (#6)
- **Selected** things (active tab, chosen language, the "You" tag) are black with
  white text and flat, so they can't be mistaken for a button.
- **Destructive** actions are red: **outlined red opens the question, filled red
  does it.** *Leave group* and *Reset all data* are outlined red buttons (white
  fill, red border, text and shadow); on a wish card, delete is an outlined red
  icon button (trash).
  The *Yes, …* answer is filled red with white text. Both use the same red
  (red 700, 9.1:1 against white), and like every button they only lift on hover,
  without changing colour. No yellow button ever deletes, leaves or
  resets. (#22, #30)
- **Good news is green, the same way**: *Gift received* is an outlined green
  icon button, its question sits in a pale green box (green 100) and *Yes, got
  it* is filled green. The button's border, icon and shadow and the filled
  *Yes* use the same green, green 700, as delete and *Yes, delete* share red
  700; white text on it is 8.1:1. Green only ever means "that worked" or "you
  got it", never a plain action. (#34)
- **Several yellow buttons on one screen are fine** when they belong to different
  actions (*Save name* and *Copy link* on Profile) or one action repeats on each
  item in a list (*I'll give this* on every wish). One decision never gets two
  yellow choices. (#30)
- **Disabled is grey**: grey fill, border and shadow, with readable grey text
  (6.3:1), so it can't pass for a pale action. It doesn't move. (#30)

### Buttons and links

- **Underline means link.** Links go somewhere; buttons do something and always
  look like buttons (border, hard shadow, they move when pressed). (#30)
- Every button is one of five kinds, defined in `src/styles.css` with all their
  states (hover, pressed, focus, disabled, saving): **yellow** `btn-primary` for
  the action, **white** `btn-secondary` for the other choice (*No, …*, *Share
  link*, *Undo*), **filled red** `btn-danger`, **outlined red**
  `btn-danger-outline`, and **filled green** `btn-success`, only for saying yes
  to good news (*Yes, got it*). (#30, #34)
- **Labels say what happens**, in one to three words: *Make my wish list*, *Add
  wish*, *Save changes*, *Create group*, never *Continue*, *OK* or *Save* on its
  own. The one exception is *Undo* (*Rückgängig*) for taking back a promise:
  next to "You're giving this" it is clear, it is a word everyone knows, and
  the question it opens says what happens. We tried *I won't give this* (#30),
  but saying it as a negative made the question confusing ("Not give this?
  Yes, I won't"). (#23)
  The other exception is *Save* (*Speichern*) for your name on Profile: it sits
  right beside the field headed *Your name*, so the longer *Save name* (*Namen
  speichern*) only repeated it.

### Icons on buttons

- **Every action has an icon before its word**, and the word always stays.
  The one exception is the forward arrow on *Make my wish list* and *Join
  group*, which goes after. Icons come from Lucide and live in `paths` in
  `src/ui.tsx`; their colour follows the text. (#41)
- **One icon, one meaning**, and the *Yes, …* answer repeats the icon of the
  button that asked (`yesIcon` on `Confirm`):
  - plus: add (*New wish*, *Add wish*, *Create group*)
  - floppy disk: save (*Save*, *Save name*, *Save changes*). The issue argued
    for a tick, since many people over 50 never used a floppy disk; we chose
    the disk anyway.
  - trash: delete (*Delete*, *Delete wish*, *Reset all data*, *Yes, delete*,
    *Yes, reset*)
  - door with an arrow out: leave or sign out (*Leave group*, *Sign out* and
    their *Yes*)
  - curved arrow: undo or put back (*Undo*, *Yes, undo*, *Put back on my list*)
  - two arrows in a circle: a new link (*Make a new link*)
  - gift: anything about a gift (*Wishes*, *I'll give this*, *Gift received*,
    *Yes, got it*). We considered a box with a tick for *Gift received* and
    kept one picture for giving and getting: colour and place tell them apart.
  - copy, share, eye / eye-off, pencil, × (close a message) as before.
- **"No, …" answers and *Cancel* stay text only.** Only the action has an
  icon, so the two answers differ in more than their first word. We tried an
  × on them: next to *No, keep* it read as "delete".
- *Deutsch* / *English* stay text only: a choice, not an action.
- **The icon has its own column.** When a label wraps (phones, German), the
  text stays centred beside the icon, never under it, and the icon is centred
  on the text's height.
- While saving, the button shows only its busy label (*Saving…*), without the
  icon: a tick or disk there would suggest it is already done. The busy label
  takes the same space, so the button keeps its width.

### Where the main button goes

- **Short forms and questions** (delete a wish, leave a group, reset): the other
  choice first, **the main action last, on the right**. People read the question
  from left to right and their eye ends at the right, so the action they came for
  is where they finish reading. On phones the buttons stack in the same order,
  with the main action at the bottom.
- **Long forms** (several fields on top of each other): **the main button on the
  left**, lined up with the fields, and any cancel or back after it. The eye moves
  down the left edge of the fields, so a button pushed to the right feels cut off
  from the form. Today's longer form, adding or editing a wish, has one full-width
  button under the fields.
- **One field and its button** (adding a wish or a group, your name on Profile):
  the button sits **right of the field**, on the same line (`.input-row`). On
  phones up to 480px it goes under the field, full width, like every button.

### Confirming

- Confirmations appear **inline**, in place, not in a pop-up window.
- The two answers start with **"Yes, …" and "No, …"**, in both languages, so
  nobody has to work out which one is "no": *Yes, delete* / *No, keep*,
  *Ja, löschen* / *Nein, behalten*. (#13)
- Wishes are **deleted**, not "removed".
- **Taking back a promise asks first**: *Undo* (a white button with a curved
  arrow, as tall as the "You're giving this" label beside it) opens "Undo? Then someone else
  can give this.", answered *No, I'll give it* / *Yes, undo* (*Nein, ich
  schenke es* / *Ja, rückgängig*). The giver may have bought the gift already,
  and a freed wish can be promised by someone else. Questions are asked
  positively, never "Not …?". (#23)
- **Marking a gift received asks first**, in green: "Already got it? Then
  we'll take it off your list, so nobody gives it twice." (*Schon bekommen?
  Dann nehmen wir den Wunsch von deiner Liste, damit ihn niemand doppelt
  schenkt.*) with *No, not yet* / *Yes,
  got it* (*Nein, noch nicht* / *Ja, bekommen*). (#34)

### Saving

- Every save waits for the server. Meanwhile its button **says what is going
  on** (*Saving…*, *Adding…*, *Deleting…*, *One moment…*), keeps its colour and
  its width, and waits; screen readers hear the new label once (`SaveButton`).
  A failure shows "That did not work. Please check your internet connection and try
  again." next to the action. The screen only moves on once the save worked, so
  nothing typed is lost. (#2)
- **A save that worked says so in a green chip**, in place next to or under
  its button (*Saved*, *New link made. The old one no longer works.*). It is
  shaped like *You're giving this*: as tall as a button, black outline, no
  shadow, so it can't pass for one. It is **green 300**, the step every chip
  uses (*You're giving this* and the invite chip use 300 of their colour);
  black text on it is 13.7:1. The tick stays in its own column on the left,
  so wrapped text never runs under it, and is about as tall as it is wide.
  Tick, first line and × share one centre line. The × (44px, just the icon,
  like the trash on a wish card) closes it; it also goes when the
  person changes what was saved. On phones it spans the full width, like the
  button above it. Green only ever means "that worked" (or, on a wish card,
  "you got it", #34). (`Done` in `src/ui.tsx`)
- Without internet, a banner says so. Opened offline, the app shows an
  illustration and "Wunsch will open as soon as you're back online" instead of an
  empty page.

### Smaller patterns

- **Wish cards have three icon buttons**, all the same 52px outlined shape with
  a hard shadow, in this order: *Gift received* (green gift), edit (black
  pencil), delete (red trash). Delete stays last. Each says its name in
  `aria-label` and `title`. While a button's question is open, it stays pressed
  in, so it's clear which card is asking. On wider screens they sit on the
  right of the card; **at 480px and narrower they move into a row under the
  wish, at the bottom right**, so the title keeps the full width. (#34)
- **A received gift leaves the group's lists** and moves to a page of its own,
  *Received* (*Bekommen*, `/wishes/received`). On *Wishes*, under the list, a
  linked card like a group or person card opens it: the title *Received* and
  *1 gift* under it, with a chevron. It only shows while there is something
  received. We tried a section with a *Show 2 received gifts* button; the
  extra button felt like a step too many. On the page each card is grey and
  dashed, with *Put back on my list* (white, acts at once: nothing is lost)
  and *Delete wish* (outlined red, asks first) side by side; on phones they
  stack, full width, in that order. A received wish can't be edited; put it
  back first. If someone had promised it, they keep it on the same grey
  dashed card as a deleted wish: "Anna got this gift. You were going to give
  it." with *Delete* ("Delete it for you? Then it is gone from here."). The
  owner still never learns it was promised, and the rest of the group simply
  stops seeing it. Your own wish count on a group page leaves received gifts
  out, like everyone else's. (#34)
- **A name is renamed where it is shown.** The group name has a small outlined
  pencil after it (44px, labelled *Rename group*). It turns the heading into a
  large text field in the same place, with *Cancel* and *Save name* under it,
  the main action on the right. Enter saves, Escape cancels, and any member can
  rename. An empty name says "Please enter a group name." (#27)
- **A promised wish that its owner deletes stays for the giver**, and only for
  them, on a grey dashed card: "Anna deleted this wish. You were going to give
  it." An outlined red *Delete* asks "Delete it for you too? Then it is gone for
  good." The owner and the rest of the group see it disappear as usual and never
  learn it was kept. It also goes when the giver stops sharing a group with the
  owner. (#23)
- **Copy link** and **Share link** look and work the same on the invite card and
  under "Use on another device". Share only appears where the browser has a share
  sheet; we tried a fallback menu (email, WhatsApp, SMS) and took it out again.
  The share icon is three joined dots, not a box with an arrow, which reads as
  "upload". (#15)
- A **secret link** (sign in on another device) is blurred by default, with a
  *Show* / *Hide* pill on it. Copy and Share work while it is hidden: they
  sit inside the same box, under the blurred QR code and link, and are never
  blurred themselves. (#16)
- Secrecy notes use an eye-off icon, not a lock.

## Devices

- **Every device has its own sign-in.** Opening the personal link signs that
  device in as a device of its own; the link itself keeps working, so opening
  it in WhatsApp and then Safari, from a bookmark or from the home-screen app
  is fine. A device already signed in as that person stays the same device.
  Nobody notices any of this. (#31)
- **Profile has no bordered cards.** *Use on another device* is a plain
  section with a heading, like *Your name* and *Language*. The hidden QR code
  and link inside it sit in a white box with a solid black frame, coloured
  like the invite card on a group page: only the link itself is grey with a
  dashed line, because a dashed line marks text to copy. (The
  invite on a group page is still a card.)
- **Profile → Your devices**, its own section under *Use on another device*,
  lists them as flat cards: a name made from the browser (*iPhone · Safari*,
  *Mac · Chrome*; brand names, the same in both languages) and *Last used
  today* / *3 weeks ago*. Names are automatic; they can't be renamed. (#1)
- **The device you're using is marked *This device*** (the black "selected"
  tag, on the same line as the name, wrapping under it only when there is no
  room) and has **no Sign out**, so nobody signs themselves out by mistake.
  Every other device has an outlined red *Sign out*, which asks "Sign out
  iPhone · Safari? To use Wunsch there again, you'll need your link." with
  *No, keep it* / *Yes, sign out*. (#1)
- **A new link is offered after signing a device out, not as a button of its
  own.** After *Yes, sign out*, one white box appears under the list and
  stays until a new link is made: "Du hast ein
  anderes Gerät abgemeldet. Falls noch jemand deinen Link haben könnte,
  erstelle einen neuen. Der alte funktioniert dann nicht mehr. Deine anderen
  aktiven Geräte bleiben angemeldet." ("andere Geräte" once more than one
  is signed out) with a white *Neuen Link erstellen* button. The box already
  says what happens, so the button acts at once: **no second question and no
  red box.** It has no ×: it stays as long as you are on Profile, until a new
  link is made. We tried a green "signed out" chip with a red question under
  it; it was too much. Once made, the box gives way to the green "New link made"
  chip, and the new link shows in the box above at once. A link forwarded by
  mistake shows up as a device once someone opens it, so it is handled the
  same way. (#1)
- **"Keep this link to yourself" is a quiet grey note** with the eye-off icon,
  under the link box. It is advice, not danger, so it is never a red callout:
  red means something gets deleted or stops working.
- A signed-out device shows the start page with a light red note (red 100,
  black text and outline, like the question boxes): "You were signed out on
  this device. Open your link again to come back." Red, because access was
  taken away. Not blue: sky is one of the people and group colours, and those
  never carry a message. (#1)
- Devices signed in before each device had its own sign-in show as one card,
  *Devices from before*, "Not opened since 9 December". Each of them leaves
  that card for one of its own the next time it opens the app. (#31)

## Empty states

- The **call to action sits inside the empty state**: no wishes shows the
  *New wish* button there, no groups shows the create-group field there. Once
  there is something in the list, the action moves back to the top.
- Empty states use **small** drawings, so the button stays on screen without
  scrolling.

## Words

- Short, plain sentences. Say what happens, not how it works.
- Every message exists in German and English; check both, German is longer.
- The list owner never learns who gives what. People who share a group with the
  giver see their name; anyone else sees **"Taken"** ("Vergeben").

## Illustrations

- **People:** Open Peeps drawings with a range of skin tones, so no one is the
  only coloured figure, and clothes from the palette.
- **Things** (gift, group, no internet): hand-drawn with Rough.js; the scripts
  are in `scripts/`.
- Drawings never use the status green or red, so nothing looks like a success or
  error message. A test checks this. ([colors.md](colors.md#illustrations))
- The welcome drawing sits flush on the bottom edge of the screen. The name step
  has no drawing.

## Not decided yet

- Adding a wish in steps: name in the list, then details, then the shop link.
  (#12)
- How people get their account back after losing their device. (#4)
