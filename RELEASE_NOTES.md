# Animated Header Avatar v0.1.1 — Experimental

Animate your equipped Steam avatar frame in the native Game Mode top bar.

- Frame animation with an on/off switch.
- Optional animation of your equipped avatar picture.
- Hide the separate status strip beside a framed header avatar.
- Respect reduced motion and pause animation when the Steam window is hidden.
- Restore the original image and styling when disabled or unloaded.
- Frontend-only; no plugin backend, root flag or API key.

## Install on Steam Deck

1. Download **animated-header-avatar-v0.1.1.zip** from this release's Assets.
   Do not extract it. The automatically generated Source code archives are for
   developers and are not the installable plugin.
2. Open **Decky Settings → General** and enable **Developer Mode**.
3. Go to **Developer → Install Plugin from ZIP File** and select the ZIP.
4. Confirm installation and open **Animated Header Avatar** in Decky.

An equipped avatar frame is required. Avatar-picture animation additionally
requires an equipped animated avatar.

## Validation and limitations

Tested live on SteamOS 3.9.5, including frame-image loading, toggling, restoration
and status-strip visibility. Eleven automated tests, TypeScript checking and the
production build pass. See VALIDATION.md in the repository for detailed evidence.

This is the first experimental public release. Steam restart recovery, route
transitions, account switches, animated avatar pictures and other Steam builds
need broader testing. Steam UI updates may require compatibility changes.

This plugin is distributed independently and is not in the official Decky store.
Development and AI-assistance notes are available in the repository. No Steam
avatar or frame artwork is included in the download.

Use the SHA256SUMS.txt asset to verify the plugin ZIP if desired.
