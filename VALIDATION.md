# Validation — 2 December 2026

## Automated

- Twenty-six Node tests pass: Steam-CDN URL resolution, external-source rejection,
  restoration, account/frame source changes, preservation of intervening Steam
  changes, image-error fallback, disconnected-node cleanup, animation gating,
  settings recovery, header-only status-strip CSS and migration of saved settings,
  plus the controller lifecycle cases documented in REVIEW.md.
- TypeScript checking passes.
- Rollup production build passes without warnings.
- Installable ZIP contains plugin.json, package.json, dist/index.js, README.md,
  VALIDATION.md and LICENSE in one top-level plugin directory.

## Live Steam Deck checks

SteamOS 3.9.5. Used a temporary frontend load through the already-enabled Steam
debugging interface. No Steam restart, game launch, profile edit or save change.

- Resolved the actual Game Mode document from Decky's shared JS context.
- Located the equipped frame supplied to Steam's native top-bar component.
- Enabled: the header image switched to that frame's animated PNG and loaded
  successfully at its native 224-pixel width.
- Verified the selected PNG has an APNG animation-control chunk declaring
  60 frames and infinite looping.
- Disabled: header source reverted to the original static PNG.
- Enabled again: header source reverted to the animated PNG and loaded.
- Unloaded: original source returned and the controller was disposed.

## Version 0.1.1: status-strip fix

- Confirmed the unwanted strip is a separate `.avatarStatus.right` element,
  three CSS pixels wide, with the online-status background rgb(76, 180, 255).
- Backed up the installed 0.1.0 plugin before updating through Decky's installer.
- Confirmed Decky loaded 0.1.1 from the installed plugin.
- Hide status strip on: computed visibility is hidden.
- Hide status strip off: computed visibility is visible.
- Switched it back on: hidden; the animated frame stays fully loaded at 224 px.
- Only one plugin stylesheet is present. Selectors require a framed header;
  status indicators elsewhere and unframed avatars are not selected.

## Version 0.1.2: lifecycle review

- Real-DOM integration tests cover 200 header replacements, 500 settings cycles,
  partial-setup rollback, slow startup, hidden windows, reduced motion, network
  recovery, account/frame changes, body/window replacement and BFCache events.
- Off-header friends/profile avatars are left unchanged in integration tests.
- Live Home/Library navigation preserves one active image, one stylesheet, two
  observers and five binding listeners. A two-second idle sample caused no
  additional avatar refreshes.
- After a ten-cycle warm-up, 100 live controller create/dispose cycles returned
  tracked resources to zero on every disposal. Chrome's Runtime.queryObjects
  found zero controller instances after the final test reference was released
  and garbage collection was requested.
- Runtime dependency audit: no known vulnerabilities reported on 2 December 2026.
- See REVIEW.md for limitations and the shared Steam-context heap samples.

These are source/loading and animation-format checks, not a visual frame-timing
measurement or a complete performance benchmark. Restart recovery, route
transitions and account changes require further checks.

No account tokens, passwords, user avatar URLs or Steam source bundles are
included in this project or its release ZIP.
