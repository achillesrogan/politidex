# Accessibility checklist

Automated checks live in `tests/a11y.spec.ts`. Run them with `npm run test:a11y`. They are not part of `npm run build`. The maintainer still has to try the site on a phone with VoiceOver and with TalkBack. This file does not record that the maintainer has done so.

## Before the phone pass

1. Open the production or preview URL on a phone, not only a desktop browser.
2. Confirm every page uses the teal device shell.
3. Confirm text can be switched to Large and Compact from the Display control in the device footer.

## VoiceOver (iPhone)

1. Settings → Accessibility → VoiceOver → On.
2. Swipe through `/`, `/people`, one `/p/{slug}` if profiles are published, `/money-flow`, `/privacy`, and `/login`.
3. The skip link should be the first item and should move focus to the main screen.
4. Every button and link should have a name. Party is spoken as text, not as a color.
5. The display controls should be reachable and should announce pressed state.
6. Turn VoiceOver off when finished.

## TalkBack (Android)

1. Settings → Accessibility → TalkBack → On.
2. Repeat the same pages.
3. Swipe order should follow the visual order: brand, navigation, screen, footer.
4. Tap targets for navigation, display buttons, and source links should be easy to hit. The styles set a 44 pixel minimum.
5. Focus should be visible as an amber outline.
6. Turn TalkBack off when finished.

## What the automated check does not cover

A real phone, a screen reader, pinch zoom, and a slow connection. Color contrast of the shell text was measured above 4.5 to 1 for the phosphor, mint, amber, and dim text on the device background. Axe still has to pass in the browser before this list is treated as done.
