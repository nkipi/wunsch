# Design decisions

What we decided about how Wunsch looks, reads and behaves, and why. Add to this
page when a decision is made, and change it when one is reversed, so the next
change starts from what we already know. Colours have their own page:
[colors.md](colors.md).

The numbers in brackets are GitHub issues.

## Who it is for

Families and friends, with people over 50 in mind. Most of the decisions below
follow from that.

- **18px text, 56px tall buttons**, and darker helper text (neutral 700) than
  usual.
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
- Checked at 320, 375, 390, 768 and 1280px in both languages, with nothing
  overflowing sideways.
- **German words are never hyphenated.** Headings wrap in balanced lines; the
  welcome headline is sized so "Geschenkwünsche," fits on one line. Names and wish
  titles never break.
- The **top bar** (logo and DE / EN) is only on the landing page, the name step
  and the join screen. Signed-in screens have the bottom navigation only, and the
  language switch is in Profile. (#18)
- **On phones up to 480px, every button is full width**, and buttons side by side
  stack, in the same order. This is set once in the base styles, so new buttons
  get it too. (#21)
- Things stay where they are: the group page always lists people first and the
  invite below, even when you are the only member.

## Buttons and actions

### Colour means something

- **Yellow with a hard shadow is only for actions.** Nothing that is merely
  selected or decorative is yellow. (#6)
- **Selected** things (active tab, chosen language, the "You" tag) are black with
  white text and flat, so they can't be mistaken for a button.
- **Destructive** actions are red: the button that opens the question is red text
  without a border (or a red trash icon), and the button that does it is filled
  red. No yellow button ever deletes, leaves or resets. (#22)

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

### Confirming

- Confirmations appear **inline**, in place, not in a pop-up window.
- The two answers start with **"Yes, …" and "No, …"**, in both languages, so
  nobody has to work out which one is "no": *Yes, delete* / *No, keep*,
  *Ja, löschen* / *Nein, behalten*. (#13)
- Wishes are **deleted**, not "removed".

### Saving

- Every save waits for the server. Its button is disabled meanwhile, and a
  failure shows "That did not work. Please check your internet connection and try
  again." next to the action. The screen only moves on once the save worked, so
  nothing typed is lost. (#2)
- Without internet, a banner says so. Opened offline, the app shows an
  illustration and "Wunsch will open as soon as you're back online" instead of an
  empty page.

### Smaller patterns

- Wish cards have their actions on the right: edit (outlined pencil) and delete
  (red trash, no border).
- **Copy link** and **Share link** look and work the same on the invite card and
  under "Use on another device". Share only appears where the browser has a share
  sheet; we tried a fallback menu (email, WhatsApp, SMS) and took it out again.
  The share icon is three joined dots, not a box with an arrow, which reads as
  "upload". (#15)
- A **secret link** (sign in on another device) is blurred by default, with a
  *Show* / *Hide* pill on it. Copy and Share work while it is hidden. (#16)
- Secrecy notes use an eye-off icon, not a lock.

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
- Asking before *Undo* on a gift you promised, and keeping a deleted wish for its
  giver. (#23)
- How people get their account back after losing their device. (#4)
- Cancelling a leaked personal link: the UX is to be agreed first. (#1)
