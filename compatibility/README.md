# Compatibility monitoring

GitHub Actions runs every six hours, on changes to main, on pull requests, and
when started manually. It runs tests, TypeScript checks, a production build and
ZIP packaging in two isolated checkouts: the pinned dependencies and the latest
published Decky API/UI/build libraries. Candidate dependency updates are not
committed and do not change the distributed plugin.

The upstream monitor reads primary sources:

- Stable Decky Loader releases from GitHub.
- Valve's stable `steam_client_steamrt64` manifest, tracking both its build number
  and Steam UI SHA-256. This matches the Steam runtime used by the inspected Deck.
- The latest published `@decky/api`, `@decky/ui` and `@decky/rollup` packages.

When a version/digest changes or the checks fail, it opens one compatibility
review issue assigned to WondrousAtelier. Further changes update that issue and add a change comment;
identical snapshots do not generate repeated comments. A source outage fails the
workflow rather than silently accepting missing version information. GitHub's
usual Actions/issue notification settings control delivery.

`upstreams.json` is the reviewed baseline, not a record automatically advanced
when a new version appears. Record live validation in `VALIDATION.md` before
advancing it. The review closes when upstreams match that deliberately updated
baseline and the automated checks pass. No baseline is advanced by the monitor.

CI cannot run Steam's proprietary Game Mode interface. A passing build cannot
prove that internal React properties, CSS modules or runtime lifecycle behavior
still work. Live testing must cover Home/Library navigation, profiles/frames,
returning from a game, disable/unload and resource cleanup. Use a draft fix PR
until those results are recorded. The system never updates Steam or Decky,
installs a candidate plugin, or publishes a release automatically.

To inspect current upstreams without creating an issue:

```sh
node scripts/check-upstream.mjs --dry-run
```

The monitor runs as a separate job with only contents-read and issues-write
permissions; pull requests run checks without the issue-maintenance job. Actions
are pinned to commit SHAs. No personal token or Deck credentials are required.
