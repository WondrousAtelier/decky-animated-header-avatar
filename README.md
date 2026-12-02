# Animated Header Avatar

A small, frontend-only Decky plugin that animates your equipped Steam avatar
frame in the native Game Mode top bar. It keeps Steam's navigation, layout and
click behaviour. Avatar-picture animation is optional and disabled by default.

## Status

Version 0.1.2. Built and tested live in SteamOS 3.9.5's installed Steam UI
on 2 December 2026. See [VALIDATION.md](VALIDATION.md) for checks and remaining
limits, and [REVIEW.md](REVIEW.md) for the lifecycle and memory review.

The inspected Steam header passes `loopDuration: "None"` and
`bLimitProfileFrameAnimationTime: true` to its avatar renderer. This plugin
selects the animated image of the equipped frame already supplied to the
header by Steam. It changes only that header image's source, leaving the
native navigation, click handlers, sizing and frame elements intact.
It does not modify Steam's files,
profile, friends list, game saves, or account settings.

## Install

This is an independently distributed plugin. It is not listed in
the official Decky Plugin Store.

1. [Download the v0.1.2 plugin ZIP](https://github.com/WondrousAtelier/decky-animated-header-avatar/releases/download/v0.1.2/animated-header-avatar-v0.1.2.zip)
   to your Steam Deck. Keep the ZIP compressed.
2. In Decky Settings, enable Developer Mode.
3. Choose Developer → Install Plugin from ZIP File and select the downloaded ZIP.
4. Confirm installation, then open Animated Header Avatar in Decky's plugin list.

You can also build the ZIP using the commands below; `pnpm package` writes it to
`release/`. Open the plugin to enable/disable frame or picture animation. Animation pauses
when Steam's document is hidden and respects reduced-motion preference by default.

Hide status strip is on by default: it hides Steam's separate online-status strip
only inside a top-bar avatar that has a frame. The setting is independent of
reduced motion. Turning the plugin off or unloading it restores the indicator.
It does not change your online presence or status indicators elsewhere in Steam.

No backend, root permission, API key, account login or profile scraping is used.
Settings are stored in the Steam UI's local storage. Unloading/uninstalling
disconnects its observer and restores the original image source.

## Build

Use Node.js 24 and pnpm 11.25.0:

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm build
pnpm package
```

## Compatibility

Steam's internal React components are not a stable API. Discovery reads the
equipped image from the existing header's React props, using the legacy
`header_profile` element and the current dashboard's AvatarButton CSS module,
instead of fixed webpack module numbers. The plugin resolves the actual Game
Mode window using Decky's findSP helper, rather than the shared JS context's
document. A document observer discovers added/removed headers, and a separate
observer watches only the current header for image changes. Work is batched per
animation frame; unrelated library changes do not trigger avatar scans. Hidden
windows pause immediately, even when animation-frame callbacks are suspended.
Startup/window recovery uses one retry timer while the UI is unavailable; there
is no periodic avatar scan while attached.
If discovery fails, the plugin keeps Steam's original rendering and displays
a waiting message. It does not download alternate artwork or
replace a frame for accounts that have none equipped.

## Tested and further validation

[Compatibility monitoring](https://github.com/WondrousAtelier/decky-animated-header-avatar/blob/main/compatibility/README.md) checks stable Steam and
Decky releases every six hours and tests both pinned and latest Decky libraries.
It opens a review issue for upstream changes or failed checks; live Steam Deck
validation is still required before shipping a compatibility update.

The lifecycle suite includes 200 header replacements and 500 settings cycles.
Live testing includes Home/Library navigation and 100 repeated controller
load/unload cycles with Chrome heap inspection. See REVIEW.md for the results.

- Test profile navigation and returning from a running game.
- Test with an animated avatar picture (this Deck uses a static avatar).
- Test an actual Steam account switch and a newly equipped frame.
- Test a full Steam restart; controller re-creation reads persisted settings,
  but a complete Steam/client restart was not performed during the review.

## Development and licence

A [WondrousAtelier](https://github.com/WondrousAtelier) project, built with the help of OpenAI Codex.
See [development notes](AI_USAGE.md) and [test results](VALIDATION.md).

The original plugin code is MIT-licensed. Third-party dependencies retain their
own licences; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Report bugs through [GitHub Issues](https://github.com/WondrousAtelier/decky-animated-header-avatar/issues),
including the SteamOS, Steam client and Decky versions and reproduction steps.
Please do not include passwords, tokens or private account data.

Sources: [Decky plugin template](https://github.com/SteamDeckHomebrew/decky-plugin-template)
and [Decky UI helpers](https://github.com/SteamDeckHomebrew/decky-frontend-lib).
