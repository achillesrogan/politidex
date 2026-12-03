# Console interaction audit

Planning note only. It matches `main` at `07eddb110546d595eff86ad1ea745abc75a4e564` (PR #31 merged). It does not change pages, copy, flags, or `noindex`. Nothing here is a merge or a deploy.

David’s review: the preview looks good, but clicking words that link to pages is too weak. The site should feel like a separate machine built for this record, operated with real buttons.

This note reconciles two reads of the same tree. The file inventory below is from a pass over every route and the shell. The control model, the back stack, and the five later pulls follow the interaction-model brief dated December 3, 2026. Where the first draft disagreed with that brief, the brief wins. The disagreements are named so they are not silent.

## Guardrails

- Original art and sounds only. No Nintendo or other copyrighted designs, fonts, typography, red-and-black frames, Poké Balls, or copied sound effects. The existing teal shell, d-pad, A and B faces, LEDs, and grille stay. Do not copy `docs/design/handheld-v2/` into production; that folder is a visual reference and is excluded from the Vercel upload.
- No scores, XP, levels, battles, or ranks. The catalog “Seen” line stays a device-only count, not a score.
- No new copy claims. Do not invent product promises.
- Approved wording on `/privacy`, `/terms`, `/methodology`, and `/about` stays word for word. Chrome around those articles may change. The article text, including its inline links, may not.
- `noindex` stays on. Do not change `POLITIDEX_ALLOW_INDEXING`, `POLITIDEX_DEEP_GATE`, or `POLITIDEX_REQUEST_LIMITS`.
- No secrets, environment, or auth-behavior changes.
- Seen stays on this device only (`politidex.seen` in `localStorage`). Do not store a seen or saved list on the server.
- Party remains a text label. Committee colors stay keyed to committee area, not party.
- Contacts stay `editor@politidex.icu` and `corrections@politidex.icu` only.

## Where the two reads agree

- Catalog and entry already have a d-pad and an A/B cluster. Document pages sit in the same teal frame and do not.
- `components/SiteFrame.tsx` moves the reader with a row of text links (`.doc-nav`) from `NAV` in `lib/site.ts`.
- B is already an `<a>`, but it jumps to a hardcoded URL (`/` from the catalog, `/people` from an entry), not to a real back stack.
- `components/handheld/HandheldBehavior.tsx` calls `preventDefault()` on arrow keys for the whole document, except inside inputs. That blocks scrolling a long article or a long tab.
- The letters `a` and `b` are global shortcuts. Those letters collide with screen-reader quick navigation.
- In-app moves in `HandheldBehavior` use `window.location.href`.
- `components/Nav.tsx` is the old newspaper header. `SiteFrame` does not render it. Leave it alone unless a later cleanup pull removes it.
- There is no Menu, Option, or Scan key. Display prefs already exist. The entry scan-in already skips itself when `prefers-reduced-motion: reduce` matches.
- Filters, tabs, the money-tree nodes, and the display choices are already `<button>`s. Catalog cards are already `<a href="/p/…">`.

## Where the brief replaces the first draft

- Hardware labels in the plan are **Menu** and **Option**, not Start and Select. Whether the printed words should be Start and Select is an open question. The roles do not change either way.
- On a document or a long tab, d-pad up and down **scroll the LCD**. They do not walk a list of links. The first draft had the d-pad move among page buttons on those screens. That is withdrawn.
- Scan does not mean “next citation.” On an entry it replays the short load reveal (skipped when reduced motion is on). On the catalog it focuses the first visible card. On a document it jumps to the top of the LCD.
- The letters `a` and `b` are removed as shortcuts. Confirm is Enter or Space on the focused control. Back is Escape. Optional Backspace only when focus is not in a field.
- A on an entry stays disabled as Compare until the wave 2 compare pull has landed. This series does not build Compare.
- Sound and haptics may exist later, both off by default. The first draft said not to add them. The brief allows them only as a later pull, and only if David wants sound at all. That is an open question.
- Soft keys under the LCD repeat A and B in words. They were not in the first draft.

## What the shell already does

`components/handheld/Shell.tsx` draws the device. `HandheldBehavior` is mounted only from `IndexView` and `EntryView`.

| Control | Where it exists now | What it does |
| --- | --- | --- |
| D-pad | `Shell` `Controls`, used by `IndexView` and `EntryView` | Catalog: move a card cursor. Entry: left/right change the official, up/down change the tab. |
| A | `Shell` `Controls`, `data-act="open"` | Catalog: open the cursor card. Entry: disabled. The title says compare is not part of this version. |
| B | `Shell` `Controls`, a `Link` with class `ab-btn` | Catalog: `/`. Entry: `/people`. Hardcoded. |
| Arrow keys, Enter, letter `a`, letter `b`, Escape | `HandheldBehavior` | Same actions, unless focus is in an input, select, textarea, or contenteditable. |
| Display | `components/DisplayPrefs.tsx` | Four real buttons: Base, Large, Regular, Compact. Stored on the device only. |
| Tabs | `components/handheld/DeepRecord.tsx` | Real tab buttons. |
| Filters | `components/handheld/IndexView.tsx` | Chip buttons and two selects. |
| Money tree | `components/moneyflow/MoneyFlowExplorer.tsx` | Node and Record buttons. |
| Skip link | `Shell` and `SiteFrame` | First focusable control. Keep it. |
| Seen | `HandheldBehavior`, key `politidex.seen` | Count of entries opened on this device. The hint says it is not a score. |

`app/handheld.css` aims for 44px targets on chips, tabs, the d-pad, A/B, and pager links, and it draws focus-visible rings on those controls. An earlier rule draws smaller d-pad keys (about 30 by 42). A later rule raises them to 44px. The 44px rule has to keep winning. Pressed state is a small shift. `prefers-reduced-motion: reduce` removes that shift and skips the entry boot.

`SiteFrame` wraps `/` and the other `(site)` routes, including `/about`, `/privacy`, `/terms`, `/methodology`, and `/money-flow`, plus the 404. It has no d-pad and no A/B. Movement is `.doc-nav`.

## 1. Link inventory

A plain link is an `<a>` or `Link` whose job is to move the reader and that is drawn as text. Two groups follow. The first should become button-styled anchors, or move into Menu, and stay `<a>`. The second stays an evidence, contact, or credit link.

### Become button-styled anchors, or move into Menu

The URL and the visible destination stay. A `<button>` that only assigns `location.href` is not a substitute.

| Location | File | What it is today |
| --- | --- | --- |
| Skip to content | `Shell.tsx`, `SiteFrame.tsx` | Link to `#main`. Keep it first. Do not restyle it into a hardware key. |
| Brand | `Shell.tsx` href `/people`; `SiteFrame.tsx` href `/` | Text badge. Keep the `href`. May look like a Catalog or Home key. |
| Section row | `SiteFrame.tsx` `.doc-nav`, labels from `lib/site.ts` `NAV` | Home, People, Connections, Money flow, Politi-Matrix, Methodology, Data Sources, Corrections, About. Text links. |
| Home actions | `app/(site)/page.tsx` | “Browse … profiles”, “See record-based connections”, “Reported money out”. Rectangle classes, still links. |
| Home tail links | `app/(site)/page.tsx` | “The Verification Standard →”, “data sources”, “About Politidex →”. |
| Catalog cards | `IndexView.tsx` | Each official is `Link` class `card` to `/p/{slug}`. Keep the `href`. |
| Previous / next | `EntryView.tsx` | Pager links. Also driven by d-pad left/right. |
| Sign in | `DeepRecord.tsx` | Text link to `/login`. Button-styled `<a href="/login">`. Do not change the surrounding explanation. |
| Footer sections | `components/Footer.tsx` | `NAV`, plus Privacy, Terms, Definitions, and Headlines when `hasHeadlineItems()` is true (it is false today). |
| Login destinations | `app/(field)/login/page.tsx` | “Back to the catalog”, “Terms”, “Privacy”, in one sentence. Submit is already a button. |
| Account destinations | `app/(field)/account/page.tsx` | “Delete my account” until the confirm form, “Back to the catalog”, “Privacy”. Save, sign out, and confirm-delete are already buttons. |
| 404 | `app/not-found.tsx` | “Return home”. |
| Coming soon | `components/ComingSoon.tsx`, used by `/analytics`, `/forecasts`, `/trending` | “Read how Politidex verifies every claim →”. `/analytics` also links `/politi-matrix` in the page file. |
| Politi-Matrix | `app/(site)/politi-matrix/page.tsx` | “published method”, and each member name to `/p/{slug}`. |
| Connections names | `app/(site)/connections/page.tsx` | Official names to `/p/{slug}`. |
| Entity popover | `components/EntityLink.tsx` | “Open the Politidex page”. |

`Footer.tsx` is in an open wave 2 pull. Do not edit it in the five pulls below. Menu can offer the same destinations without changing the footer file.

Do not add `/forecasts`, `/trending`, or `/analytics` to Menu while those pages still describe sample data that was removed. Politi-Matrix can stay in Menu if the page remains.

### Stay real evidence, contact, or credit links

They remain `<a href>` with a visible name. A later pass may paint a small “Open source” face on them. Do not turn them into `<button>`s. Do not edit `Fact.tsx`, `Footer.tsx`, `HowToRead`, or the four frozen articles in the five pulls below.

| Location | File | What it is |
| --- | --- | --- |
| `[source]` and the retrieval date | `components/Fact.tsx` | The claim’s official source. Wave 2 makes the date more visible. Sequence with that pull. Do not rewrite `Fact.tsx` here. |
| Cited source name, bill URL, giver URL | `DeepRecord.tsx` | Official bill, committee, and citation links. |
| Career and note `data-source` | `DeepRecord.tsx`, `EntryView.tsx` | Some are attributes only. Making them “Open source” anchors overlaps the wave 2 source-visibility pull. Sequence it. |
| How to read | `components/HowToRead.tsx` | Official source names. Wave 2 has its own money-page note. Do not rewrite this wording. |
| Money explorer | `MoneyFlowExplorer.tsx` | “Source page”, fact links, “Open the cited source”. |
| FEC committee URL | `app/(site)/connections/page.tsx`, `app/(site)/org/[slug]/page.tsx` | Evidence. Member names on connections may be button-styled. The FEC URL stays a source anchor. |
| Definitions | `app/(site)/definitions/page.tsx` | “Official reference”. |
| Data sources | `app/(site)/data-sources/page.tsx` | Each source name. |
| Corrections log source | `app/(site)/corrections/page.tsx` | The entry’s source URL, when an entry exists. The log is empty. The mailto stays. |
| Methodology inline URLs | `app/(site)/methodology/page.tsx` | FEC, LDA, and the corrections page. Frozen text. `lib/terms-copy.test.mjs` asserts pieces of the legal pages. |
| About inline links | `app/(site)/about/page.tsx` | Methodology, GitHub, mailto. Frozen text. |
| Terms inline links | `app/(site)/terms/page.tsx` | Corrections page, privacy page, mailto. Frozen text. |
| Privacy mail | `app/(site)/privacy/page.tsx` | `mailto:editor@politidex.icu`. Frozen text. |
| Page trust | `components/PageTrust.tsx` | “Report an error” mailto to corrections. |
| Device foot mail | `Shell.tsx`, `SiteFrame.tsx` | The two addresses. Compact text links are fine. They are addresses, not section navigation. |
| GitHub | `Footer.tsx`, `about/page.tsx` | Source repository. |
| Portrait credit | `EntryView.tsx` | Required credit. Keep it visible. |
| Career and committee | `components/CareerRecord.tsx`, `components/CommitteeInfo.tsx` | Source name, bill, bulk file, roster, committee site. |
| Source card | `components/SourceCard.tsx` | “Open the cited source”. |

## 2. Physical controls

Every screen shows the same hardware row: d-pad, A, B, Menu, Option, and Scan. Visible labels are ordinary English. They are not Nintendo marks.

The on-screen keys are visible hardware. They are not the only way to move. Every destination also exists as a button-styled `<a>` or a real `<button>` on the LCD. A phone user can tap the screen. A browser with JavaScript off can still follow links.

| Control | Role | Keyboard | Touch | Notes |
| --- | --- | --- | --- | --- |
| D-pad up / down | Move the cursor one row, or scroll the active LCD when the screen is a document or a long tab. Page Up and Page Down jump a screen. Home and End jump to the start or end of the LCD. | `ArrowUp` / `ArrowDown`, `PageUp` / `PageDown`, `Home` / `End` | Tap the d-pad. Wheel and trackpad scroll the LCD. | Never steal arrows inside a text field, select, or contenteditable. Never steal arrows a screen reader is using as its own cursor. On long legal pages, up and down only scroll. |
| D-pad left / right | Catalog: move the card cursor. Entry: previous or next official. Documents: do not change page as a surprise. | `ArrowLeft` / `ArrowRight` | Tap the d-pad. Entry swipe left/right already changes official. Do not swipe-navigate when the touch started in a scrollable text field. | |
| A | Confirm: open the focused card or menu item. Compare only after the wave 2 compare pull has landed, and only if that control is enabled. If a citation is focused, A may activate that source link. | Enter or Space on the focused control. Do not bind the letter `a`. | Tap A, or tap the card or menu button. | A is a `<button>` when it only confirms focus. If A’s job is “go to this URL” with JavaScript off, the destination is also a real `<a>`. Catalog cards already are. |
| B | Back. See the next section. | Escape. Optional Backspace only when focus is not in a field. Do not bind the letter `b`. | Tap B. | B is an `<a>`, or a `<button>` with a noscript `<a>` twin, so it works without JavaScript. |
| Menu | Open or close the menu: Catalog, Money flow, Connections, About, Methodology, Data sources, Corrections, Privacy, Terms, and Sign in or Account. Not forecasts, trending, or analytics. | A documented shortcut such as Alt+M, or Enter on the Menu button. Do not use a bare `s` or `m` if it collides with assistive tech. | Tap Menu. | Modal dialog: `role="dialog"`, focus trap inside the dialog only, Escape closes and returns focus to Menu. |
| Option | Catalog: focus the filters. Entry: cycle tabs or focus the tab list. Documents: focus Display prefs. | Enter on the Option button, or a documented shortcut. | Tap Option. | Does not navigate away. |
| Scan | Entry: replay the short load reveal, skipped when reduced motion is on. Catalog: focus the first visible card. Documents: jump to the top of the LCD. | Enter on Scan. | Tap Scan. | Feedback, not a score. Do not add “scanning complete” marketing copy. |
| Soft keys | Captions under the LCD that repeat A and B. Catalog: Open / Back. Entry: Next tab / Back, or Open source / Back when a citation is focused. | Same as A and B. | Tap the soft key. | If a soft key navigates, it is an `<a>` styled as a button. |
| Skip to content | Unchanged. | Tab, then Enter. | | First focusable control. |

## 3. Navigation

The LCD shows one screen. The URL still names that screen, so refresh, share, and the browser Back button keep working.

```
Home (/)
  ├─ Catalog (/people)
  │    └─ Entry (/p/[slug])  ← left/right to adjacent entries
  │         └─ Compare, only after the wave 2 compare pull
  ├─ Money flow (/money-flow)
  │    └─ Recipient or committee drill-down on the same route
  ├─ Connections (/connections)
  │    └─ Entry or org page
  ├─ About (/about)
  ├─ Methodology (/methodology)
  ├─ Data sources (/data-sources)
  ├─ Corrections (/corrections)
  ├─ Privacy (/privacy)
  ├─ Terms (/terms)
  ├─ Definitions (/definitions)
  ├─ Login (/login) / Account (/account)
  └─ Org (/org/[slug])
```

Home, Catalog, Money flow, Connections, and About are the main Menu items. Legal and method pages hang off Menu, or off About, not off a long text nav.

### What B does

1. If a dialog is open (Menu, citation popover, display help), B or Escape closes it and does not leave the page.
2. Else if this tab has a previous Politidex screen, B does what the browser Back button does (`router.back()`), so B and the browser agree.
3. Else, a deep link or an empty history goes to a parent:
   - Entry → Catalog (`/people`)
   - Catalog, Money flow, Connections, About, legal pages, login → Home (`/`)
   - A money-flow branch that is in-page state collapses one level. If it is already at the top, B goes Home.
4. B on Home does not loop. What it should do instead is an open question (nothing, or open Menu).

Do not keep today’s hardcoded B (`/` on the catalog, `/people` on the entry) except as the fallback in step 3.

Replace `window.location.href` with the Next.js router for in-app moves. Left and right on an entry still change the URL to `/p/[next-slug]` and push history.

### URLs

- Every screen keeps a real URL.
- An entry tab may gain a hash or `?tab=path` so a refresh lands on the same tab. That is additive. Existing `/p/[slug]` links must keep working.
- A pasted URL opens that screen inside the device. Seen still updates only on this device.
- Refresh stays on the same URL.
- The deep-record gate, the flags, and sign-in rules do not change.

Tapping a catalog card, a Menu item, or a home button goes to the same place as focusing it and pressing A. People are not required to use the d-pad.

### Screen notes

**Home.** A title screen of large buttons, still `<a>`: Catalog, Money flow, Connections, About. A secondary row: Methodology, Data sources, Corrections. Existing count figures stay display, not links, unless a count is already a destination. D-pad moves among those buttons. A opens the focused one. Option opens Display. Scan focuses the first menu button. Do not add claims. “The Verification Standard →”, “About Politidex →”, and “data sources” become button-styled anchors. Decorative arrows may go. The meaning and the destination stay.

**Catalog.** Keep `a.card`. D-pad moves the cursor. A or Enter opens it. B uses the back stack, fallback Home. Option focuses filters. Scan focuses the first visible card. Soft keys: Open / Back. Hint text may say arrows move the cursor, A or Enter opens an entry, and B goes back. Do not promise Compare.

**Entry.** Left and right change official. Up and down scroll the active LCD. They are not the only way to change tabs. Option, or left and right while the tab list is focused, cycles tabs. Tab buttons stay `button` with `role="tab"`. A stays the disabled Compare until that pull has landed. If a citation is focused, A may activate that source link. B closes a popover, else the back stack, else the catalog. Scan replays the load reveal, skipped when reduced motion is on. “Sign in” becomes a button-styled `<a href="/login">` without changing the explanation around it.

**Money flow.** Do not rewrite HowToRead. D-pad up and down scroll, or move among rows when the explorer is focused. A opens the focused branch, the same as today’s click. An official FEC source stays a separate “Open source” `<a>`. B collapses a branch, or goes Home when the tree is at the top. Option jumps to the how-to-read panel that is already there.

**About, privacy, terms, methodology.** Do not change a word, including every inline link. D-pad up and down, Page Up and Page Down, Home and End scroll the LCD. The article stays fully readable. Menu is how the reader leaves. If a compact row of button-styled `<a>`s remains for the same `NAV` destinations, each is at least 44px tall, so a browser without JavaScript still has a list of pages. Option jumps to Display prefs. Inline links stay anchors with the same href and the same visible destination.

## 4. Feedback and accessibility

| State | Look |
| --- | --- |
| Rest | Existing shell color and edge. Labels use the type already on A and B. |
| Focus | Amber `focus-visible` outline, on the dark LCD and on the hardware cluster. No `outline: none` without a replacement. |
| Press | The existing small shift on the d-pad and A/B, extended to Menu, Option, and Scan. Under reduced motion, keep a color change and skip the movement. |
| Disabled | Today’s disabled A. Also B when the open question leaves it inert on Home. |
| Catalog cursor | `.is-cursor` stays a highlight, not a rank. The d-pad highlight and `:focus-visible` should be the same amber outline, so tabbing and the d-pad are one path. |
| Toggle | `aria-pressed` for filters, display choices, and any sound or haptics toggle. |

Sound, if David wants it at all: off by default, an original short quiet cue, a visible Sound Off / On control next to Display, stored only on the device. No sound when the toggle is off, when the document is hidden, or when reduced motion is on, unless David says otherwise.

Haptics: `navigator.vibrate` only, only where the API exists, off by default, same kind of visible toggle, short burst, none in text fields, none if the API is missing. No server storage. Prefer not to add a privacy sentence for a device-only toggle. Display already works that way. A new privacy sentence needs David’s approval and is not part of these pulls.

Other accessibility rules:

- Links that navigate stay `<a>` or Next `Link`, styled as buttons. Actions that do not change the URL stay `<button type="button">`.
- Every hardware control has a stable `aria-label`. The cluster stays `role="group"` and `aria-label="Device controls"`, and includes the new keys.
- No keyboard trap, except the Menu dialog, which traps focus until it closes and then returns focus to Menu.
- Do not hijack arrows in fields. Do not hijack arrow scrolling on a long article or tab panel. Do not bind the letters `a` or `b`.
- 44px minimum on every hardware key, nav button, soft key, and LCD menu button, including a phone about 390px wide.
- Base / Large display prefs stay. Large text and browser zoom must not clip the hardware or the LCD.
- JavaScript off: home buttons, catalog cards, B, Menu destinations, footer and legal anchors, sign-in, and source citations still navigate. Filters may show every card, which is today’s HTML. Deep tabs that already depend on `/api/entry/…/deep` keep that limit. Do not hide the teaser, the name, or the office without JavaScript.
- Skip to content stays first.

## 5. Five pulls, in order

Each pull is off the latest `main`, with a normal commit. No force push. The agent does not merge. Re-fetch `main` before each branch. Do not stack them on #32–#44.

Do not edit, in any of the five:

- `components/Fact.tsx` (wave 2 source date and fact-link pulls)
- `components/Footer.tsx` (wave 2 corrections pull)
- compare pages, compare libraries, or the disabled Compare behavior (wave 2 compare pull)
- `components/HowToRead.tsx` and the money-page how-to-read copy (wave 2 money note)
- CI workflow files (`#32` and any later CI edit)

Also still open, for sequencing rather than for a ban: #36 edits `Shell.tsx`, #37 and #38 edit `EntryView.tsx` and `DeepRecord.tsx`, #40 edits the money-flow page, the connections page, and `DeepRecord.tsx`, #44 edits `app/handheld.css` and `SiteFrame.tsx`. Land the shared chrome before those wave 2 pulls change the same files, or pause I1 and I2 until those pulls are on `main`, then branch again. Do not race `HandheldBehavior.tsx` or `handheld.css`.

| Pull | Scope | Files | Avoid |
| --- | --- | --- | --- |
| I1. Shared hardware | One `DeviceControls` used by `Shell` and `SiteFrame`: d-pad, A, B, Menu, Option, Scan, soft keys. Document pages get the cluster. `.doc-nav` becomes button-styled anchors, or Menu plus a noscript button row. 44px, focus, pressed. No new keyboard hijacking yet. | New `components/handheld/DeviceControls.tsx`. `Shell.tsx`. `SiteFrame.tsx`. `app/handheld.css`. Hint strings in `IndexView.tsx` and `EntryView.tsx` only if a label must change. | The ban list above. #36 and #44 touch `Shell.tsx`, `SiteFrame.tsx`, and `handheld.css`. Sequence. |
| I2. Navigation and keys | History-aware B. Next.js router instead of `window.location.href`. Menu dialog. Option and Scan. Arrows scroll documents and entry panels. Tabs cycle from Option or from a focused tab list. Remove global `a` and `b`. | `HandheldBehavior.tsx`, or a hook shared with document pages. A small `lib` helper if needed. `DeviceControls.tsx`. | Same ban list. Do not enable Compare. |
| I3. Home and LCD buttons | Home menu buttons. Sign-in button-anchor. Pager restyle. Login and account link restyle. | `app/(site)/page.tsx` (destinations only, no new claims). The sign-in anchor’s class in `DeepRecord.tsx` only. Pager markup in `EntryView.tsx`. `app/(field)/login/page.tsx`. `app/(field)/account/page.tsx`. | Do not edit `/about`, `/privacy`, `/terms`, or `/methodology`. #37 and #38 also edit `EntryView.tsx` and `DeepRecord.tsx`. Sequence. |
| I4. Feedback toggles | Sound off by default, only if David wants sound. Haptics off by default. Reduced motion already respected. Original cues only. | `DisplayPrefs.tsx` or a sibling toggle. A tiny client helper. CSS. | No server storage. No new privacy sentence unless David approves a draft. Prefer a device-only toggle, like Display. |
| I5. Tests | Keyboard flows and axe for the new chrome. | New tests, or an addition after #43 and #44 so two pulls are not inventing the Playwright suite at once. | Do not rewrite #32. Add a job only if that workflow is already on `main`. |

After I1, the screenshot baselines in #43 will not match until that pull updates them. That update belongs on #43, not in I1.

## 6. Checks, when a pull is actually built

This document is not a build. When the five pulls are made, the checks are:

- Keyboard only: Home, Catalog, Enter opens an entry, tabs can still be scrolled, Escape or B returns along the real history, then B returns Home.
- A fresh tab on `/p/[slug]`: B goes to `/people`, not to an empty history.
- Browser Back and Forward match B on Home → Catalog → Entry.
- Arrow keys scroll `/methodology` and `/privacy` and do not change route.
- Arrows and Backspace behave normally in a select, the login email field, and any other field.
- The letter `b` does not leave the page. The letter `a` does not open a card.
- Menu is a dialog. Tab stays inside it. Escape closes it. Focus returns to Menu.
- A screen reader hears names on the hardware, links on the cards, links on citations, and tabs on the tabs.
- Axe on Home, `/people`, one entry, `/money-flow`, `/about`, `/privacy`, `/terms`, and `/methodology`: no new serious contrast or name failures.
- Hardware and main menu buttons are at least 44px, including a phone about 390px wide.
- Reduced motion: no scan animation, the entry is immediately ready, press does not move.
- Sound and haptics default off. When off, there is no audio and no `vibrate`.
- JavaScript off: home links, catalog cards, B, legal anchors, and `[source]` links still navigate. `noindex` is still present.
- `lib/terms-copy.test.mjs` still passes. A diff of `/privacy`, `/terms`, `/methodology`, and `/about` is empty.
- Existing node tests, `check-rendered`, gitleaks, and the OPSEC scan still pass.

## 7. Open questions for David

These are not decided here.

1. Should the hardware buttons say Menu and Option, or Start and Select?
2. On Home, should B do nothing, or open Menu?
3. Should the visible `.doc-nav` row disappear once Menu exists, or stay as a compact button row?
4. Are original click or scan sounds wanted at all, or should feedback stay visual, with haptics off by default?
5. When Compare ships, is A on the entry “Compare”, with “Open source” as a soft key when a citation is focused?
