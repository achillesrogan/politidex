# Console interaction audit

Planning note for the handheld shell on `main` at `07eddb1`. It does not change pages, copy, or `noindex`. No score, rank, XP, or battle is proposed. Approved wording on `/privacy`, `/terms`, `/methodology`, and `/about` stays as written. New art is not required: the existing d-pad, A and B faces, LEDs, and grille are the device.

David’s review: clicking a word that happens to be a link is too weak. Navigation and actions should feel like buttons on a separate machine built for this record.

## What already behaves like a device

`components/handheld/Shell.tsx` draws the shell. `components/handheld/HandheldBehavior.tsx` listens for the d-pad and the keyboard, but only when `IndexView` or `EntryView` mounts it.

| Control | Where it exists now | What it does |
| --- | --- | --- |
| D-pad | `Shell` `Controls`, used by `IndexView` and `EntryView` | Index: move the cursor. Entry: left/right change the official, up/down change the tab. |
| A | `Shell` `Controls`, `data-act="open"` | Index: open the cursor card. Entry: disabled. The label says compare is not part of this version. |
| B | `Shell` `Controls`, a `Link` with class `ab-btn` | Index: `/`. Entry: `/people`. |
| Arrow keys, Enter, A, B, Escape | `HandheldBehavior` | Same actions, unless focus is in an input, select, or textarea. |
| Display | `components/DisplayPrefs.tsx` | Four real buttons: Base, Large, Regular, Compact. |
| Tabs | `components/handheld/DeepRecord.tsx` | Real tab buttons. |
| Filters | `components/handheld/IndexView.tsx` | Chip buttons and two selects. |
| Money tree | `components/moneyflow/MoneyFlowExplorer.tsx` | Node and Record buttons. |
| Skip link | `Shell` and `components/SiteFrame.tsx` | Real link to `#main`. Keep it. |

`SiteFrame` is the shell for every `(site)` route and the 404. It has no d-pad, no A, and no B. Its navigation is a row of text links.

## 1. Plain text links

A plain link is an `<a>` or `Link` whose job is to move the reader, and that is drawn as text or an underline rather than a device key. Source citations and mail addresses are listed separately because they should stay links.

### Shell and frame

| Place | File | What the words do |
| --- | --- | --- |
| Skip to content | `components/handheld/Shell.tsx`, `components/SiteFrame.tsx` | Jump to `#main`. Keep as a link. |
| Brand “Politidex / Record reader” | `Shell.tsx` (href `/people`), `SiteFrame.tsx` (href `/`) | Go home or to the catalog. Should be a device key that is still a link. |
| Section names | `SiteFrame.tsx` maps `NAV` from `lib/site.ts` | Home, People, Connections, Money flow, Politi-Matrix, Methodology, Data Sources, Corrections, About. Text links. |
| Editorial and corrections addresses | `Shell.tsx`, `SiteFrame.tsx` | `mailto:` to `editor@politidex.icu` and `corrections@politidex.icu`. Keep as links. |
| B Back | `Shell.tsx` `Controls` | Already a round key, but it is a `Link`, not a `<button>`. The face is right. The doc pages do not have it. |

### Footer

`components/Footer.tsx`, rendered inside `SiteFrame` only. People, profiles, sign-in, and account do not show this footer.

| Place | What the words do |
| --- | --- |
| `NAV` labels | Same sections as the frame. Text links. |
| Privacy, Terms | Text links. |
| Definitions | Text link. |
| Headlines | Text link, only when `hasHeadlineItems()` is true. It is false today. |
| Source code on GitHub | External link. Keep as a link. |
| Editorial and corrections addresses | `mailto:`. Keep as links. |

### Routes

| Route | File | Plain in-site links | Leave as links |
| --- | --- | --- | --- |
| `/` | `app/(site)/page.tsx` | “Browse … profiles”, “See record-based connections”, “Reported money out”, “The Verification Standard →”, “data sources”, “About Politidex →”. The first three have a rectangle class. They are still text links, not device keys. | None of these leave the site. |
| `/people` | `components/handheld/IndexView.tsx` | Each official is a `Link` with class `card`. The d-pad moves a cursor class. A click on the card is still a normal link click. | The card must remain an `href` to `/p/{slug}`. |
| `/p/[slug]` | `components/handheld/EntryView.tsx` | Previous and next are text-like pager links. | Source credits inside `Fact` and portrait credits. |
| `/p/[slug]` deep record | `components/handheld/DeepRecord.tsx` | “Sign in”. Bill labels and giver names when they have a URL. | `Fact` “[source]”, `Cited` source name, official bill and giver URLs. |
| `/about` | `app/(site)/about/page.tsx` | “Verification Standard”. | GitHub. `mailto:` editorial and corrections. Do not edit the sentences. |
| `/methodology` | `app/(site)/methodology/page.tsx` | “corrections page” (twice). | `mailto:`. Official FEC, LDA, Congress, and other source URLs inside the method. Do not edit the sentences. |
| `/privacy` | `app/(site)/privacy/page.tsx` | None in the prose besides mail. | `mailto:editor@politidex.icu`. Do not edit the sentences. |
| `/terms` | `app/(site)/terms/page.tsx` | “corrections page”, “privacy page”. | `mailto:`. Do not edit the sentences. |
| `/corrections` | `app/(site)/corrections/page.tsx` | None for in-site pages. | `mailto:`. Each logged source URL, when an entry exists. The file is empty. |
| `/definitions` | `app/(site)/definitions/page.tsx` | None in-site. | “Official reference” to the term’s source URL. |
| `/data-sources` | `app/(site)/data-sources/page.tsx` | None in-site. | Each source name is an external link. |
| `/connections` | `app/(site)/connections/page.tsx` | Official names to `/p/{slug}`. | FEC committee URLs. |
| `/money-flow` | `app/(site)/money-flow/page.tsx` plus `HowToRead` and `MoneyFlowExplorer` | None in the page file itself. | `HowToRead` source names. Explorer “Source page”, fact links, and “Open the cited source”. |
| `/org/[slug]` | `app/(site)/org/[slug]/page.tsx` | Member names go through `EntityLink`. | FEC id and “Open the cited source” in `EntityLink` and `SourceCard`. |
| `/politi-matrix` | `app/(site)/politi-matrix/page.tsx` | “published method”, each member name to `/p/{slug}`. | None external in the row. |
| `/analytics`, `/forecasts`, `/trending` | those pages via `components/ComingSoon.tsx` | “Read how Politidex verifies every claim →”. Analytics also links “Politi-Matrix” in the page file. | None. |
| `/login` | `app/(field)/login/page.tsx` | “Back to the catalog”, “Terms”, “Privacy”, written as a sentence with middots. | None. The submit control is already a button. |
| `/account` | `app/(field)/account/page.tsx` | “Delete my account” (until the confirm form), “Back to the catalog”, “Privacy”. | None. Save, sign out, and the confirm delete are already buttons. |
| 404 | `app/not-found.tsx` | “Return home”. | None. |
| Record popover | `components/RecordPopover.tsx` | None. Drag handle and Close are buttons. | None. |
| Source card | `components/SourceCard.tsx` | “Open the Politidex page” is in `EntityLink`, not here. | “Open the cited source” and the excerpt link. |
| Career block | `components/CareerRecord.tsx` | None in-site. | Source name, bill URL, bulk file. |
| Committee block | `components/CommitteeInfo.tsx` | None in-site. | Roster and committee site URLs. |
| Page trust line | `components/PageTrust.tsx` | None. | “Report an error” is `mailto:corrections@politidex.icu`. |

`/rss/headlines.xml` and `/sitemap.xml` are not screens. API routes are not screens.

## 2. Button model

The machine has one face. Every route uses it. The face is the controls that already exist, plus two keys that are not on the device yet: Start and Select.

| Key | Role | Element |
| --- | --- | --- |
| D-pad | Move the highlight. Do not follow a link. | `<button type="button">` |
| A | Activate the highlight. | `<button type="button">` |
| B | Leave this screen for the parent screen. | Styled as a key. The element stays `<a href>` so Back has a real URL. |
| Start | Open and close the section menu. | `<button type="button" aria-expanded>` |
| Select | Open and close display options (the four `DisplayPrefs` buttons). | `<button type="button" aria-expanded>` |
| Scan | Move to the next source citation on this screen. Do not leave the site. | `<button type="button">` |
| Display Base / Large / Regular / Compact | Already real buttons. | Stay buttons. |

A is not a battle, a score, or a compare. On an entry it can focus the open tab’s first source, or do nothing, until a comparison exists. It must not say the reader won.

### How each route uses the keys

| Route | D-pad | A | B | Start | Select | Scan |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | Move among Catalog, Connections, and Money. | Open the highlighted one. | No parent. B does nothing visible. | Section menu. | Display. | Next in-page source, if any. |
| `/people` | Move the card cursor, as now. | Open that official. | Home. | Section menu. | Display. | Not used. |
| `/p/[slug]` | Left/right: previous and next official. Up/down: tabs, as now. | Focus the first source in the open tab. Do not open compare. | Catalog. | Section menu. | Display. | Next source in the open tab. |
| Doc screens (`/about`, `/methodology`, `/privacy`, `/terms`, `/corrections`, `/definitions`, `/data-sources`, `/connections`, `/money-flow`, `/org/[slug]`, `/politi-matrix`, `/analytics`, `/forecasts`, `/trending`) | Move among that screen’s device keys only, not through every word in a paragraph. | Activate the highlighted key. | Home, except a profile-linked org page, which goes back to the official when the URL has one. | Section menu. | Display. | Next citation. |
| `/login`, `/account` | Do not steal keys while a field is focused. This is already how `HandheldBehavior` works. | Submit the focused form control when it is a button. | Catalog. | Section menu. | Display. | Not used. |
| 404 | No list. | Home. | Home. | Section menu. | Display. | Not used. |

### What stays a real link

Keep an `<a href>` in all of these cases. A device face may be painted on the in-site ones. Do not replace them with a `<button>` that only runs `location.href`.

- Skip to content.
- Every in-site destination: catalog cards, previous and next official, section menu items, home actions, “Return home”, login and account destinations. The visible control is a key. The DOM is still a link with a real `href`. That is what a screen reader and a search tool follow. `noindex` stays on the pages either way.
- Official source URLs, including `Fact` “[source]”, career cites, committee rosters, FEC and LDA and Congress links, and “Open the cited source”.
- `mailto:editor@politidex.icu` and `mailto:corrections@politidex.icu`.
- The GitHub source link.
- Sentences on `/privacy`, `/terms`, `/methodology`, and `/about`. Do not pull those words out of the paragraph to make a button. The device chrome around the page can offer the same destination without rewriting the sentence.

External and mail links are not A-button targets. Scan may focus them. A does not open them. The reader follows them with Enter, as a normal link.

## 3. Focus, press, and reduced motion

Today, `app/handheld.css` already has:

- `:focus-visible` outlines on chips, selects, tabs, d-pad, A/B, cards, and the pager.
- `:active` press (a 1 or 2 pixel shift) on d-pad, A/B, chips, and tabs.
- `@media (prefers-reduced-motion: reduce)` removing those shifts and skipping the entry boot animation in `HandheldBehavior`.

Gaps:

- `SiteFrame` nav links, footer links, and home “link” class text have no key face and no shared press state.
- Display buttons have a focus outline. They do not have the d-pad press shift, and they are easy to miss as keys.
- Doc screens do not mount `HandheldBehavior`, so arrow keys scroll the browser instead of moving a highlight.
- The catalog cursor class `is-cursor` is not the same as keyboard focus. A screen reader user tabbing through cards is not the same path as the d-pad. Both have to work. The d-pad highlight and `:focus-visible` should be the same amber outline.
- Reduced motion is implemented for the entry boot and for transforms. Any new menu open has to be instant when `prefers-reduced-motion: reduce` is set. No shake, no score flash, no “power up”.

Proposed states, for every device key:

| State | Look |
| --- | --- |
| Rest | Existing shell color, 2 pixel edge, label in the same type already used on A and B. |
| Highlight (d-pad or roving tabindex) | Amber outline, same as `:focus-visible`. |
| Press | 2 pixel shift down, edge removed. Not used when reduced motion is on. |
| Disabled | The current A-disabled treatment. Used when a key has no target, including B on `/`. |
| Toggle on | `aria-pressed="true"` for filters, display choices, Start, and Select. |

Keyboard, in addition to the keys already handled:

| Key | Action |
| --- | --- |
| Arrow keys | D-pad, except inside inputs. |
| Enter or A | Activate highlight, except inside inputs. |
| B or Escape | Back, except inside inputs. Escape closes Start or Select first. |
| Enter on a focused link | Follow it. Do not prevent that. |
| Tab | Browser order: skip link, brand, Start, the open menu if any, the screen, Select, display keys, footer links. Do not trap Tab. |

## 4. Small pulls, in order

Wave 2 pulls that are still open touch some of these files. Do not edit those files in the same change. The note says when to wait.

| Order | Change | Files | Wait for |
| --- | --- | --- | --- |
| 1 | Button face for keys that already exist: d-pad, A, B, display, chips, tabs. New stylesheet only, so `app/handheld.css` is untouched. | New `app/console-controls.css`, imported from `Shell.tsx` | #36 also edits `Shell.tsx` (corrections link). Land #36 first, or keep this import to one line and expect a small merge. |
| 2 | `ConsoleLink`: an `<a>` with the key face and a real `href`. No new dependency, so `package.json` stays out of it. | New `components/handheld/ConsoleLink.tsx` | None. |
| 3 | Home actions and 404 and Coming Soon use `ConsoleLink`. | `app/(site)/page.tsx`, `app/not-found.tsx`, `components/ComingSoon.tsx` | None of these are in wave 2. |
| 4 | Login and account sentence-links become `ConsoleLink`. Words stay. Submit buttons stay buttons. | `app/(field)/login/page.tsx`, `app/(field)/account/page.tsx` | #42 does not edit these pages. If a later follow UI lands in the account page, do this first. |
| 5 | Catalog cards keep `href` and gain the key face. D-pad highlight uses the same outline as focus. | `components/handheld/IndexView.tsx`, `components/handheld/HandheldBehavior.tsx` | Neither file is in wave 2. |
| 6 | Start menu and Select, mounted from the shell. Section links stay links inside the menu. | New `components/handheld/StartMenu.tsx`. Wire it in `Shell.tsx` and `SiteFrame.tsx`. | `SiteFrame.tsx` is in #44. `Shell.tsx` is in #36. Do this after both, or accept those two merges. |
| 7 | Doc screens get the d-pad, B, and Scan. Arrow keys move only among `ConsoleLink`s on that screen. | `components/handheld/HandheldBehavior.tsx` (extend the mode), `SiteFrame.tsx` | After step 6. |
| 8 | Entry pager and tab keys. A focuses the first source and does not enable compare. | `components/handheld/EntryView.tsx`, `components/handheld/DeepRecord.tsx` | #37 and #38 edit both files. #40 edits `DeepRecord.tsx`. Land those first. |
| 9 | Money and connection screens: in-site official names use `ConsoleLink`. Source URLs stay plain links. | `app/(site)/money-flow/page.tsx`, `app/(site)/connections/page.tsx`, `components/moneyflow/MoneyFlowExplorer.tsx` | #40 edits the money-flow page, the connections page, and `DeepRecord.tsx`. Land #40 first. Do not restyle `MoneyReading` copy. |
| 10 | Citation links stay links. A CSS face for `.cite` can wait until `Fact.tsx` is stable. | `app/console-controls.css` only, if it can target `.cite` without editing `Fact.tsx` | #38 and #39 edit `Fact.tsx`. Do not edit `Fact.tsx` in this series. |
| 11 | Reduced motion for the Start and Select panels: no animation when the media query matches. | `app/console-controls.css`, `StartMenu.tsx` | After step 6. #44 also changes focus CSS in `app/handheld.css`. Keep motion rules in the new file. |

`package.json`, Playwright configs, and screenshot baselines are in #43 and #44. This series does not add a dependency and does not change those tests. After the keys land, the smoke screenshots in #43 will not match until someone updates the baselines. That update is a follow-up on #43, not part of these pulls.

`/compare` and follows are #41 and #42. This series does not turn A into compare and does not add a follow key.

## Out of scope

- Rewriting `/privacy`, `/terms`, `/methodology`, or `/about`.
- New illustrations, characters, or a second device.
- Points, levels, XP, battles, or a winner state.
- Removing `noindex`.
- Making external sources or mail addresses into buttons that hide the URL.
