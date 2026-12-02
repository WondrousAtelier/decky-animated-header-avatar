# Animated Header Avatar v0.1.2

Lifecycle cleanup and recovery fixes following a focused memory review.

## Fixed

- Release detached header images as soon as their header is removed.
- Roll back all observers and listeners if setup fails before retrying.
- Pause immediately when Steam is hidden or reduced motion is enabled.
- Recover from slow UI startup, UI-window replacement and network failures.
- Prevent stale callbacks from recreating resources after the plugin is unloaded.
- Watch image changes only inside the current header, avoiding unnecessary scans.

## Validation

26 automated tests pass, including 200 header replacements and 500 settings
cycles. TypeScript checking, production build and runtime dependency audit pass.
Live SteamOS 3.9.5 checks include Home/Library navigation and 100 repeated
controller create/dispose cycles. Chrome heap inspection found zero retained
controller instances after disposal and releasing the last test reference.

See REVIEW.md and VALIDATION.md for the evidence and limits. A full Steam restart,
real account switch, animated-avatar picture and returning from a running game
were not tested during this review; other Steam builds may need compatibility
updates. No universal zero-leak or performance claim is made.

## Install or update

1. Download **animated-header-avatar-v0.1.2.zip** from Assets. Keep it compressed;
   the automatic Source code archives are not the installable plugin.
2. In Decky Settings, enable Developer Mode if necessary.
3. Choose Developer → Install Plugin from ZIP File, select the ZIP and confirm.
4. Open Animated Header Avatar in Decky to adjust its settings.

The ZIP includes the plugin, documentation and third-party licence notices.
SHA256SUMS.txt contains the download's verification checksum.

This remains independently distributed and is not in the official Decky store.
