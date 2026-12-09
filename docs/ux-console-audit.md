# Console interaction audit

Planning note only. It matches `main` at `07eddb110546d595eff86ad1ea745abc75a4e564` (PR #31 merged). It does not change pages, copy, flags, or `noindex`. Nothing here is a merge, a deploy, or an approval to build.

The maintainer wants large buttons instead of “click this word” links, and a device look: casing, screen, LEDs, bezel. The maintainer then decided the site does **not** need an on-screen d-pad, A, B, Start, or Select. Phones already provide touch, swipe, native scroll, and back. This note is that touch-first plan.

## This replaces the earlier key scheme

The December 3 interaction brief **replaces** the earlier on-screen hardware scheme in this file: the d-pad, A/B as fake console keys, Menu/Option/Scan as a gamepad cluster, soft keys that repeat A and B, and the open questions about Start/Select labels and what B does on Home. Do not implement that scheme.

What changed:

- Remove the on-screen d-pad, A, B, Start, Select, and Option. Do not add them. Remove the cluster already on `/people` and `/p/[slug]`.
- Remove arrow-key cursor movement, the global letters `a` and `b`, and the document-level swipe that changes the official. Those fight native scroll, swipe-back, and screen readers.
- The device look stays as **styling only**: teal casing, LCD bezel, indicator LEDs, scanline screen. It is a frame, not a set of fake buttons the user must operate.
- Touch-first: native scrolling; swipe-back and the browser Back button are honored; in-app destinations are large (44px or more) real buttons.
- Chrome that remains: a compact **bottom action bar** of button-styled real anchors — **Back, Home, Scan, Menu** — and a **footer link row** of Privacy, Terms, Methodology, and About.
- Optional desktop keyboard shortcuts may exist. They must never override text fields, screen-reader keys, or scrolling.
- No sound at all. No haptics. `.doc-nav` is removed. Legal and about article wording stays frozen word for word. `noindex` and the feature flags stay as they are. Seen stays on this device only.

There are **no remaining open questions** on this interaction model. When wave 2 ships Compare, it is a labeled 44px button on the entry, not a hardware A key.

The file inventory below is from a pass over every route on this tree. Where an earlier draft of this note proposed a d-pad on document pages, letter shortcuts, or Scan as “next citation,” that draft is withdrawn.

## Guardrails

- Original art only. No Nintendo or other copyrighted designs, fonts, typography, red-and-black frames, Poké Balls, or copied sound effects. This work adds no audio. Do not copy `docs/design/handheld-v2/` into production, and do not port its d-pad. That folder is a visual reference and is excluded from the Vercel upload. Reuse the casing and LCD look only.
- No scores, XP, levels, battles, or ranks. The catalog “Seen” line stays a device-only count (`politidex.seen` in `localStorage`), not a score, and it is not stored on the server.
- No new copy claims. Do not invent product promises.
- Approved wording on `/privacy`, `/terms`, `/methodology`, and `/about` stays word for word. Chrome around those articles may change. The article text, including its inline links, may not.
- `noindex` stays on. Do not change `POLITIDEX_ALLOW_INDEXING`, `POLITIDEX_DEEP_GATE`, or `POLITIDEX_REQUEST_LIMITS`.
- No secrets, environment, or auth-behavior changes.
- Party remains a text label. Committee colors stay keyed to committee area, not party.
- No sound, no sound toggle, no `<audio>`, no Web Audio, no `navigator.vibrate`, no haptics toggle.
- Contacts stay `editor@politidex.icu` and `corrections@politidex.icu` only.

## What the shell already does

Two shells share the teal device look. Catalog and entry still ship a fake hardware cluster. Document pages still use a text nav.

**Catalog and entry** (`components/handheld/Shell.tsx`, `IndexView.tsx`, `EntryView.tsx`, `HandheldBehavior.tsx`, `DeepRecord.tsx`):

- A d-pad and A/B cluster exist on `/people` and `/p/[slug]` (`Controls` / `ControlsBar`). Remove this cluster. Do not leave a hidden d-pad in the DOM.
- Today, arrow keys move a catalog cursor or change the official and the tabs. A opens a card, or is a disabled Compare. B is a `Link` hardcoded to `/` or `/people`. The keyboard also binds the letters `a` and `b`. A document-level swipe changes the official. Arrow keys call `preventDefault()` on the whole document except inside fields. All of that goes away.
- Keep what already works: catalog cards as `<a href="/p/…">`; filter chips as `<button>`s and `<select>`s; the entry reveal that respects `prefers-reduced-motion`; Display text size and density in the device foot; 44px targets and focus-visible rings on cards, chips, and tabs. An earlier CSS rule draws smaller d-pad keys. Those keys are removed, so the smaller rule goes with them. The 44px rule still applies to cards, tabs, the bottom bar, and pager links.

**Document pages** (`components/SiteFrame.tsx`, used by `/`, `/about`, `/privacy`, `/terms`, `/methodology`, `/money-flow`, and the other `(site)` routes, plus the 404):

- They sit inside the device and move with a row of text links (`.doc-nav`) from `NAV` in `lib/site.ts`: Home, People, Connections, Money flow, Politi-Matrix, Methodology, Data Sources, Corrections, About. Remove `.doc-nav`.
- `components/Footer.tsx` already lists those sections plus Privacy, Terms, and Definitions. Keep a real footer row of Privacy, Terms, Methodology, and About. Keep any other footer href that `lib/terms-copy.test.mjs` requires, including `/corrections`.
- The home page still reads like a newspaper article, with a few ink-bar CTAs and several “→” text links.

**Other problems:**

- `HandheldBehavior` uses `window.location.href`, which drops history and can disagree with browser Back and swipe-back.
- Sign-in, “The Verification Standard →”, “About Politidex →”, and the Previous/Next pager are still word-like links.

`components/Nav.tsx` is the old newspaper header. `SiteFrame` does not render it. Leave it alone unless a later cleanup pull removes it.

## 1. Touch-first controls

The device frame is visual. People use the phone or desktop browser they already have.

| Control | What it does | How it is built |
| --- | --- | --- |
| Native scroll | The LCD and long articles scroll normally. | No `preventDefault` on arrow keys, wheel, touch, or Page Up/Down. No custom scroll hijack. |
| Browser Back and swipe-back | Return to the previous real history entry. | In-app moves use the Next.js router, not `window.location.href`. Do not capture the left-edge or back swipe. |
| Bottom bar: Back | Same idea as Back, with a no-JS fallback. | A real `<a>` whose `href` is a parent screen: entry → `/people`; most other pages → `/`. With JavaScript, if this tab has in-app history, the control may call `router.back()` instead. The fallback `href` stays on the anchor. If a dialog is open, Back or Escape closes the dialog and does not leave the page. On Home, Back follows browser history when there is some; otherwise the control is disabled, or it simply goes to `/`, which is the current page. |
| Bottom bar: Home | Go to `/`. | Button-styled `<a href="/">`. |
| Bottom bar: Scan | Entry: replay the short “entry loaded” reveal, skipped when reduced motion is on. Catalog or document: jump to the top of the LCD (`#main`). | The in-page jump is `<a href="#main">` and works without JavaScript. The reveal, if present, is a `<button type="button">` and does nothing without JavaScript. Not a score. No new “scanning complete” copy. |
| Bottom bar: Menu | Catalog, Money flow, Connections, About, Methodology, Data sources, Corrections, Privacy, Terms, and Sign in or Account when those routes exist. Do not add `/forecasts`, `/trending`, or `/analytics`. | Prefer a real `<a href="#site-menu">`, or a small `/menu` page, so the list works without JavaScript. With JavaScript it may open as a dialog (`role="dialog"`, focus trap only while open, Escape and Back close it, focus returns to Menu). |
| In-LCD buttons | Open a profile, open Money flow, change tab, previous or next official, Sign in. | Navigating controls are `<a>` or Next `Link`, styled as buttons, 44px minimum. Actions that do not change the URL are `<button type="button">`. |
| Source citations | Open the official record. | Stay visible real `<a>`s. A small “Open source” face is optional. Do not turn evidence into a control that is not an anchor. |
| Footer row | Reach legal and about pages. | Real links: Privacy, Terms, Methodology, About. The style may match the device. The hrefs and labels stay. Keep any other footer href the terms-copy tests require, including `/corrections`. |
| Skip to content | Already present. Keep it first. | Unchanged. |
| Optional desktop shortcuts | Convenience only. | Never required. Off inside `input`, `select`, `textarea`, and contenteditable. Never bound to letters screen readers use for quick navigation, including `a`, `b`, `h`, and `k`. |

Optional desktop shortcuts, and only those:

- Tab, Shift+Tab, Enter, and Space use native button and link behavior.
- Escape closes an open dialog or popover only. It does not leave the page when nothing is open, except that it may close a popover.
- Do not bind arrow keys to navigation. Arrows scroll the page, move the caret, or, only when focus is already inside the entry tab list, move between tabs. They must not change the official, change the route, or call `preventDefault` on the document.
- Do not bind the letters `a` or `b`.

The bottom bar and the footer row appear on every screen, including About and the legal pages.

## 2. Link inventory

From the current tree. The first table is what becomes a button-styled anchor, or moves into the bottom bar, Menu, or footer. The second stays an evidence, contact, or credit link.

### Become button-styled anchors, or move into the bar, Menu, or footer

The URL and the visible destination stay. A `<button>` that only assigns `location.href` is not a substitute.

| Location | File | What it is today | What to do |
| --- | --- | --- | --- |
| D-pad, A, B | `Shell.tsx` `Controls` / `ControlsBar`, rendered by `IndexView.tsx` and `EntryView.tsx` | Fake hardware. A on an entry is a disabled Compare. B is a `Link` to `/` or `/people`. | Remove. Do not leave it hidden. |
| Skip to content | `Shell.tsx`, `SiteFrame.tsx` | Link to `#main`. | Keep first. Do not turn it into a bar key. |
| Brand | `Shell.tsx` href `/people`; `SiteFrame.tsx` href `/` | Text badge. | Keep the `href`. May look like a device badge. |
| Section row | `SiteFrame.tsx` `.doc-nav`, labels from `lib/site.ts` `NAV` | Home, People, Connections, Money flow, Politi-Matrix, Methodology, Data Sources, Corrections, About. | Remove `.doc-nav`. Those destinations live in Menu. Privacy, Terms, Methodology, and About also stay in the footer row. |
| Home actions | `app/(site)/page.tsx` | “Browse … profiles”, “See record-based connections”, “Reported money out”. | Large button-styled `<a>`s. No new claims. |
| Home tail links | `app/(site)/page.tsx` | “The Verification Standard →”, “data sources”, “About Politidex →”. | Button-styled `<a>`s. The decorative arrow may go. The meaning stays. |
| Catalog cards | `IndexView.tsx` | `Link` class `card` to `/p/{slug}`. | Keep the `href`. Drop `.is-cursor` painting. Ordinary `:focus-visible` is enough. |
| Previous / next | `EntryView.tsx` | Pager links, also driven by swipe and the d-pad. | Large button-styled `<a>`s. No document-level swipe. |
| Sign in | `DeepRecord.tsx` | Text link to `/login`. | Button-styled `<a href="/login">`. Do not change the explanation around it. |
| Footer sections | `components/Footer.tsx` | `NAV`, plus Privacy, Terms, Definitions, and Headlines when `hasHeadlineItems()` is true (it is false today). | Keep a real row of Privacy, Terms, Methodology, and About, plus any href the terms-copy tests require. Do not edit this file in I1–I3 if #36 is still changing it. Menu can offer the same destinations. |
| Login | `app/(field)/login/page.tsx` | “Back to the catalog”, “Terms”, “Privacy” in one sentence. Submit is already a button. | Button-styled anchors. Do not change the legal destinations. |
| Account | `app/(field)/account/page.tsx` | “Delete my account” until confirm, “Back to the catalog”, “Privacy”. Save, sign out, and confirm-delete are already buttons. | Button-styled anchors for the page moves. |
| 404 | `app/not-found.tsx` | “Return home”. | Button-styled `<a href="/">`. |
| Coming soon | `components/ComingSoon.tsx`, used by `/analytics`, `/forecasts`, `/trending` | “Read how Politidex verifies every claim →”. `/analytics` also links `/politi-matrix` in the page file. | Button-styled anchors. Do not add these three routes to Menu. |
| Politi-Matrix | `app/(site)/politi-matrix/page.tsx` | “published method”, and each member name to `/p/{slug}`. | Member names may be button-styled `<a>`s. The method link stays an anchor. |
| Connection names | `app/(site)/connections/page.tsx` | Official names to `/p/{slug}`. | Button-styled `<a>`s. |
| Entity popover | `components/EntityLink.tsx` | “Open the Politidex page”. | Button-styled `<a>`. |

### Stay real evidence, contact, or credit links

| Location | File | What it is |
| --- | --- | --- |
| `[source]` and the retrieval date | `components/Fact.tsx` | The claim’s official source. Wave 2 makes the date more visible. Do not rewrite `Fact.tsx` in I1–I3. |
| Cited source name, bill URL, giver URL | `DeepRecord.tsx` | Official links. A sign-in restyle must not rewrite these. |
| Career and note `data-source` | `DeepRecord.tsx`, `EntryView.tsx` | Some are attributes only. Making them “Open source” anchors overlaps the wave 2 source pull. Sequence it. |
| How to read | `components/HowToRead.tsx` | Official source names. Do not rewrite this copy. Wave 2 has its own money note. |
| Money explorer | `components/moneyflow/MoneyFlowExplorer.tsx` | “Source page”, fact links, “Open the cited source”. |
| FEC committee URL | `app/(site)/connections/page.tsx`, `app/(site)/org/[slug]/page.tsx` | Evidence. |
| Definitions | `app/(site)/definitions/page.tsx` | “Official reference”. |
| Data sources | `app/(site)/data-sources/page.tsx` | Each source name. |
| Corrections log source | `app/(site)/corrections/page.tsx` | The entry’s source URL, when one exists. The log is empty. The mailto stays. |
| Methodology inline URLs | `app/(site)/methodology/page.tsx` | FEC, LDA, and the corrections page. Frozen text. |
| About inline links | `app/(site)/about/page.tsx` | Methodology, GitHub, mailto. Frozen text. |
| Terms inline links | `app/(site)/terms/page.tsx` | Corrections page, privacy page, mailto. Frozen text. |
| Privacy mail | `app/(site)/privacy/page.tsx` | `mailto:editor@politidex.icu`. Frozen text. |
| Page trust | `components/PageTrust.tsx` | “Report an error” mailto to corrections. |
| Device foot mail | `Shell.tsx`, `SiteFrame.tsx` | The two addresses. Compact text links. They are addresses, not section navigation. |
| GitHub | `Footer.tsx`, `about/page.tsx` | Source repository. |
| Portrait credit | `EntryView.tsx` | Required credit. Keep it visible. |
| Career and committee | `components/CareerRecord.tsx`, `components/CommitteeInfo.tsx` | Source name, bill, bulk file, roster, committee site. |
| Source card | `components/SourceCard.tsx` | “Open the cited source”. |
| Record popover | `components/RecordPopover.tsx` | Close and the drag handle are already buttons. |

`/rss/headlines.xml`, `/sitemap.xml`, and the API routes are not screens.

## 3. Navigation

The LCD shows one screen. Large buttons and the bottom bar move the reader. The phone’s back gesture and the browser Back button stay in charge of history.

```
Home (/)
  ├─ Catalog (/people)
  │    └─ Entry (/p/[slug])  ← Previous/Next are large <a>s, not swipes
  │         └─ Compare, as a labeled button, only after the wave 2 compare pull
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

### What Back does

1. If a dialog or popover is open, Back or Escape closes it and does not leave the page.
2. Otherwise browser history wins. The bar, the browser Back button, and the system swipe-back should all move to the previous history entry. That requires the Next.js router, and it requires that we do not intercept back swipes.
3. The Back control’s `href` is always a parent, for no JavaScript and for a cold deep link:
   - Entry → `/people`
   - Catalog, Money flow, Connections, About, legal pages, login → `/`
   - A money-flow branch that is in-page state collapses one level. The route stays `/money-flow`.
4. Those parent URLs are fallbacks, not a second stack. Do not keep today’s hardcoded B (`/` on the catalog, `/people` on the entry) in a way that ignores history when the reader arrived from somewhere else.

### URLs

- Every screen keeps a real, shareable URL.
- An entry tab may gain a hash or `?tab=path` so a refresh lands on the same tab. That is additive. Existing `/p/[slug]` links must keep working.
- A pasted URL opens that screen inside the device frame. Seen still updates only on this device.
- Refresh stays on the same URL.
- The deep-record gate, the flags, and sign-in rules do not change.

### Screen notes

**Home.** A title screen of large button-styled `<a>`s: Catalog, Money flow, Connections, About. A secondary row: Methodology, Data sources, Corrections. Existing count figures stay display unless they are already destinations. The page scrolls natively. Bottom bar: Back (history or `/`), Home, Scan (jump to `#main`), Menu. Do not add claims.

**Catalog.** People tap a card. Filters stay chips and selects. The grid scrolls natively. Bottom bar: Back (fallback `/`), Home, Scan (`#main` or the first card), Menu. Hint text describes tapping a card and using filters. It does not mention arrows, A, or Enter as the way to open a card. Do not promise Compare.

**Entry.** The portrait and the open tab scroll natively. Tabs stay `button` with `role="tab"`. Arrows change tabs only when the tab list itself is focused. Previous and Next are large button-styled `<a>`s. No document-level swipe. Compare is not in this work. The disabled A control is removed with the cluster and is not replaced yet. Bottom bar: Back (history, fallback `/people`), Home, Scan (the reveal if motion is allowed, otherwise `#main`), Menu.

**Money flow.** The page and the tree scroll natively. Do not rewrite HowToRead. Opening a recipient stays the existing control, at least 44px, not a d-pad confirm. Official FEC links stay evidence anchors. Back collapses an expanded branch, otherwise history or Home.

**About, privacy, terms, methodology.** Do not change a word, including every inline link and everything `lib/terms-copy.test.mjs` asserts. Native scroll only. No `.doc-nav`. Bottom bar plus the footer row. Inline links stay anchors. They may be styled as small “Open source” or “Open page” buttons without changing wording or hrefs.

## 4. Feedback and accessibility

- Focus: extend the amber `focus-visible` outline to the bottom bar, Menu, in-LCD buttons, and footer links. It stays visible on the dark LCD. Do not set `outline: none` without a replacement.
- Pressed: a color or brightness change is enough. Under `prefers-reduced-motion: reduce`, no movement.
- Drop `.is-cursor`. It existed for the d-pad.
- No sound. No haptics.
- Reduced motion: no scan beam, no slide, no bounce. The entry is ready immediately, as today.
- Links that navigate stay `<a>` or Next `Link`, styled as buttons. Actions that do not change the URL stay `<button type="button">`.
- Back, Home, Scan, and Menu have stable accessible names. The bar is `role="navigation"` (or a group) labeled “Page” or “Device menu”, not a gamepad.
- Full keyboard use is native Tab and Enter. The only focus trap is a modal Menu, which returns focus to Menu when it closes.
- No document-level arrow hijack. No letter `a` or `b` shortcuts.
- 44px minimum on the bottom bar, in-LCD nav buttons, cards, tabs, and pager links, including a viewport about 390px wide.
- Base and Large display prefs stay. Large text and browser zoom must not clip the bar or the LCD.
- JavaScript off: home buttons, catalog cards, Back, Home, Menu, Scan when it is `#main`, footer anchors, and `[source]` links still navigate. Deep tabs that already depend on `/api/entry/…/deep` keep that limit. Do not hide the teaser, the name, or the office without JavaScript.
- Skip to content stays first.

## 5. Five pulls, in order

Each pull is off the latest `main`, with a normal commit. No force push. The agent does not merge. Re-fetch `main` before each branch. Do not stack them on #32–#44.

Wave 1, still open, do not overlap: #32 CI, #33 weekly re-check, #34 health, #35 legal brief.

Wave 2, sequence around these: #36 corrections log and footer, #37 fact dates (`EntryView.tsx`, `DeepRecord.tsx`), #38 data-gap wording (those files and `Fact.tsx`), #39 shareable fact links (`Fact.tsx`), #40 money note (`money-flow` page, `connections` page, `DeepRecord.tsx`), #41 compare, #42 follows, #43 Playwright smoke, #44 axe and `app/handheld.css` plus `SiteFrame.tsx`.

Do not implement Compare, a `Fact.tsx` redesign, footer corrections copy, or HowToRead copy in these pulls. Footer presentation may change only enough to keep Privacy, Terms, Methodology, and About visible, and only after #36 if that pull is still editing `Footer.tsx`. If #44 is already editing `handheld.css` or `SiteFrame.tsx`, or #43 is inventing the Playwright suite, wait and branch from the new `main`. Do not race those files.

There is no d-pad pull and no sound or haptics pull. I4 is not used.

| Pull | Scope | Files | Avoid |
| --- | --- | --- | --- |
| I1. Device chrome, no fake hardware | Keep the casing, LCD, and LEDs as styling. Remove the d-pad, the A/B cluster, `Controls` / `ControlsBar`, and `.doc-nav`. Add the bottom bar (Back, Home, Scan, Menu) as button-styled real `<a>`s. Scan is `#main` or a button. Keep the footer row of Privacy, Terms, Methodology, and About. Home CTAs become large button-styled anchors. No new claims. 44px, focus, pressed, reduced motion. | `Shell.tsx`, `SiteFrame.tsx`, `app/handheld.css`. Stop rendering `Controls` in `IndexView.tsx` and `EntryView.tsx`. `app/(site)/page.tsx` destinations only. Footer presentation only if #36 has landed or is not touching that file. | `Fact.tsx`, the four article bodies, `HowToRead.tsx`, compare, workflows, audio, `vibrate`. #36 edits `Shell.tsx`. #44 edits `handheld.css` and `SiteFrame.tsx`. Sequence. |
| I2. Native back, scroll, and Menu | Stop document-level `preventDefault` on arrows. Remove letter `a` / `b` and swipe-to-change-entry. Use the Next.js router. History-aware Back with the parent `href` as fallback. Menu is a progressive enhancement over an in-page `#site-menu` list. Desktop shortcuts only as in section 1. | `HandheldBehavior.tsx`, simplified or replaced so it no longer paints a cursor or hijacks keys. A small Menu helper if needed. | Same avoids as I1. Do not enable Compare. |
| I3. Remaining LCD buttons | Sign-in button-anchor. Previous/Next restyle. Login and account link restyle. Hint text no longer mentions arrows, A, or B. | The sign-in class in `DeepRecord.tsx` only. Pager and hints in `EntryView.tsx` and `IndexView.tsx`. Link classes in `app/(field)/login/page.tsx` and `app/(field)/account/page.tsx`. | Do not edit `/about`, `/privacy`, `/terms`, or `/methodology`. #37, #38, and #40 also edit `EntryView.tsx` and `DeepRecord.tsx`. Sequence. |
| I4 | Not used. Sound and haptics are out. | None. | |
| I5. Tests | Touch: tap cards and the bottom bar, native scroll on a long legal page, Back and browser history. Keyboard: Tab through the bar, Enter on a card, arrows still scroll `/methodology`, letters `a` and `b` do not navigate, no arrow hijack in a text field. Axe on the key routes. Assert no d-pad or A/B cluster, no `.doc-nav`, no `<audio>`, no `navigator.vibrate`, and that the footer legal and about links work with JavaScript off. | New tests, or an addition after #43 and #44 so two pulls are not inventing the Playwright suite at once. | Do not rewrite #32. Add a job only if that workflow is already on `main`. |

After I1, the screenshot baselines in #43 will not match until that pull updates them. That update belongs on #43, not in I1.

## 6. Checks, when a pull is actually built

This document is not a build. When the pulls are made:

- Touch: Home, tap Catalog, tap a card, the entry opens, the tab content scrolls with a finger, and swipe-back returns to the catalog when that was the previous history entry.
- A fresh tab on `/p/[slug]`: the Back bar’s fallback goes to `/people`.
- Browser Back and Forward on Home → Catalog → Entry match. No `window.location` jump that drops history.
- `/methodology` and `/privacy` scroll with touch, wheel, and arrow keys. Arrows do not change route.
- Arrows and Backspace behave normally in a select and in the login field.
- The letter `b` does not leave the page. The letter `a` does not open a card.
- Menu is reachable without JavaScript. With JavaScript it is a dialog, Tab stays inside, Escape closes it, and focus returns to Menu.
- No on-screen d-pad, A, B, Start, or Select. No `.doc-nav`.
- A screen reader hears names on the bar, links on the cards, links on citations, and tabs on the tabs.
- Axe on Home, `/people`, one entry, `/money-flow`, `/about`, `/privacy`, `/terms`, and `/methodology`.
- The bottom bar, home buttons, cards, and pager are at least 44px, including a viewport about 390px wide.
- Reduced motion: no scan animation, the entry is immediately ready.
- No audio, no sound toggle, no `navigator.vibrate`.
- JavaScript off: home buttons, catalog cards, Back, Home, Menu, Scan when it is `#main`, footer Privacy / Terms / Methodology / About, and `[source]` links still work. `noindex` is still present.
- `lib/terms-copy.test.mjs` still passes. A diff of the four article files is empty.
- Existing node tests, `check-rendered`, gitleaks, and the OPSEC scan still pass.

## 7. Open questions

None. The earlier questions about Start and Select, and about what B does on Home, no longer apply. Those keys are not in the plan.

When Compare ships in wave 2, it is a labeled button on the entry, not an A key. That does not need a separate decision now.
