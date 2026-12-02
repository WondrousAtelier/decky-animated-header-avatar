# Proposed pull request

**Target:** `mazillka/deckyhub-registry`, branch `develop`

**Title:** `feat: add Animated Header Avatar`

## Summary

Adds [Animated Header Avatar](https://github.com/WondrousAtelier/decky-animated-header-avatar)
to the Customization category and updates the README's repository table in the
same order as the registry.

The plugin animates the equipped Steam avatar frame in the native Game Mode top
bar. It optionally animates an equipped avatar picture and hides the separate
status strip beside framed header avatars. It is a frontend-only plugin with
an empty flags list and no custom backend.

## Release and identity

- Stable release: [v0.1.2](https://github.com/WondrousAtelier/decky-animated-header-avatar/releases/tag/v0.1.2).
- ZIP pattern: `animated-header-avatar-v*.zip`; source archives are excluded.
- Detected plugin name: `Animated Header Avatar`, matching the ZIP's plugin.json.
- The ZIP's package.json identifies `WondrousAtelier/decky-animated-header-avatar`.
- Release assets include the plugin ZIP and SHA256SUMS.txt. GitHub also supplies
  a SHA-256 digest for the ZIP.
- Distributed from the author's GitHub releases; not listed in the official
  Decky Plugin Store. No store-only or source-switching flags are added.

## Compatibility

This adds one schema-version-1 entry using existing keys and an existing category.
It does not change existing entries, update-source defaults, registry endpoints,
badges or warnings. Existing DeckyHub clients can read the entry using the
current schema. Installation and updates continue through their existing
confirmation flow.

## Plugin testing

The plugin's repository documents 26 passing automated tests and live SteamOS
3.9.5 checks, including Home/Library navigation and 100 controller lifecycle cycles.
Full Steam restart, real account switching, animated-avatar pictures and returning
from an active game still need broader testing. See the repository's REVIEW.md
and VALIDATION.md for the evidence and limits.

The development notes disclose use of OpenAI Codex. This submission does not
claim an independent human security audit or official Decky approval.

## Registry validation

See validation.md in this preparation directory for the commands and results.

## Submission status

Submitted on 2026-12-02 as
[mazillka/deckyhub-registry#355](https://github.com/mazillka/deckyhub-registry/pull/355),
targeting `develop`. Awaiting upstream checks and maintainer review.
