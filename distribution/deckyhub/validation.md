# DeckyHub listing validation

Checked on 2026-12-02. Submitted as
[mazillka/deckyhub-registry#355](https://github.com/mazillka/deckyhub-registry/pull/355).

## Scope and versions

- Registry target: `mazillka/deckyhub-registry`, `develop` at
  `0cabeb6057e79ee63e8077cd33cd502d9c6c6064`.
- Production parser: `mazillka/deckyhub-plugin`, `main` at
  `04e15698573b54c2783ff8459a61f6c3ce461638`.
- Plugin release: [v0.1.2](https://github.com/WondrousAtelier/decky-animated-header-avatar/releases/tag/v0.1.2).
- Patch: two files, ten additions. Adds one registry entry and its matching README
  row. All 1,100 existing entries remain unchanged; schemaVersion remains 1.

## Results

| Check | Result |
| --- | --- |
| `python scripts/validate.py --offline` | 1,101 entries; zero errors or warnings |
| Production parser `python -m unittest tests.test_registry_schema`, with `DECKYHUB_REGISTRY` pointing to the candidate registry | Four tests passed |
| `python scripts/validate.py --base-registry <unmodified-apps.json>`, with GitHub authentication | Changed entry passed; one ZIP read; zero errors or warnings |
| `python -m unittest discover -s tests`, with `DECKYHUB_PLUGIN` pointing to the production parser checkout | 210 tests run; passed, with four skips |
| `git apply --cached --check <registry.patch>` against the untouched base index | Passed |
| All registry repository links checked through GitHub GraphQL | 1,101 resolved; zero missing or archived |

The four skipped tests require POSIX bash (two), a separate deckyhub-ext checkout
(one), and real YARA binaries (one). These checks were not exercised locally.
Scanner messages emitted by mocked unit tests are fixtures, not a scan of our ZIP.

One unrelated existing entry redirects from `humzakh/Decky-Xbox-Wireless` to
`HK-Decky-Plugins/Xbox-Wireless`. It is left unchanged to keep this submission
limited to our plugin; the registry guide requests renamed repositories be fixed
in a separate PR. Our repository resolves under its exact declared name.

## Release asset

The selector matches exactly one installable ZIP in the checked release channels.
The ZIP's `plugin.json` name matches `detect.names`, and its `package.json`
repository matches the listing. The release is stable, not a prerelease.

- Asset: `animated-header-avatar-v0.1.2.zip`
- Size: 30,196 bytes
- SHA-256: `481e337984f9398a6266d5e48d10243020cb344a52cfc0b956123cc4e4201d02`

These are listing and packaging checks. Plugin behavior and testing limits are
documented separately in [REVIEW.md](../../REVIEW.md) and
[VALIDATION.md](../../VALIDATION.md). They do not imply official store approval
or an independent security audit.

## Applying the prepared patch

From a fresh registry checkout on a topic branch based on `develop`:

```sh
git apply --check /path/to/registry.patch
git apply /path/to/registry.patch
python scripts/validate.py --offline
```

Revalidate against the current upstream branch and latest release assets before
opening the PR. Use [submission.md](submission.md) as the proposed PR description.
