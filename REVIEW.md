# Lifecycle and memory review — v0.1.2

Reviewed and tested on 2 December 2026. The review found real edge-case cleanup
and recovery problems in v0.1.1; the fixes are included in v0.1.2.

## Findings and fixes

1. **Detached header images could remain referenced.** The old document observer
   inspected added nodes and mutations inside the header, but could miss removal
   of the header's ancestor. Its image Map then retained detached nodes until
   another refresh. The new topology observer handles removed roots, releases
   their images immediately, and disconnects observation of old roots.
2. **Partial setup could leave resources behind.** A failure after registering an
   observer or listener could schedule a retry without undoing completed steps.
   Setup now records each disposer immediately and rolls back before retrying.
   Disposal is idempotent and stale settings callbacks cannot recreate resources.
3. **Pausing depended on an animation-frame callback.** A hidden window can stop
   those callbacks before cleanup runs. Visibility and reduced-motion events now
   restore images synchronously and cancel pending work.
4. **Recovery was incomplete.** Startup stopped after six attempts, old UI windows
   were not rebound, and failed images stayed suppressed for the same element.
   A single bounded-backoff timer now waits for the UI, page lifecycle events
   handle window replacement/BFCache, and reconnecting or explicitly toggling
   settings permits failed artwork to retry.
5. **Observation was broader than necessary.** Image/class observation now runs
   only inside the current header. Unrelated library mutations do not rescan
   avatar props. Subscribers, observers, stylesheet, image listeners, frames and
   retry timer have explicit cleanup paths.

## Automated evidence

26 tests pass, including real JSDOM MutationObserver/event dispatch rather than
only source inspection. Stress cases include 200 route/header replacements and
500 disable/enable cycles. Assertions check bounded images, observers, listeners,
stylesheets, scheduled callbacks and cleanup closures; disposal returns them to
zero. Further tests cover failures during setup, slow startup, source/account
changes, body/window replacement, failed artwork, and avatars outside the header.

TypeScript checking and the production Rollup build pass. JSDOM is a development
dependency and is not included in the installed plugin. The runtime dependency
audit reported no known vulnerabilities at the time of this review.

## Live Steam Deck evidence

Tested through the running Steam UI on SteamOS 3.9.5:

- The reviewed frame loaded and stayed animated with the status strip hidden.
- Home → Library → back retained one active header and one stylesheet.
- A two-second idle sample performed zero extra avatar refreshes.
- After ten warm-up cycles, 100 additional controller create/dispose cycles kept
  active resource counts at one image, one stylesheet, two observers and five
  binding listeners. Every disposal reported zero owned resources and no
  scheduled frame or retry.
- Chrome heap inspection after disposal and releasing the last test reference
  found **zero instances of the reviewed controller**. This checks actual retained
  objects, not just the plugin's diagnostic counters.

After requested garbage collection, the shared Steam JS heap used 87,607,648
bytes before the measured cycles, 87,784,868 after the first 50, and 87,933,020
after the next 50. That approximately 0.31 MiB change covers the whole shared
Steam context, including other plugins, caches and JIT bookkeeping. It cannot be
attributed entirely to this plugin; the controller-retention measurement found
no accumulated controller objects.

## What this establishes

No remaining plugin lifecycle leak was detected in these tests. This is not a
proof of zero leaks under every Steam update or a complete CPU/GPU/decoder-memory
benchmark. A full Steam restart, real account switch, animated-avatar picture,
return from an active game and other Steam/client builds still need broader
testing. A normal release label means the tested version is considered usable;
it does not claim those untested scenarios have been verified.
