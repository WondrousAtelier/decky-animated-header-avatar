import test from "node:test";
import assert from "node:assert/strict";
import { steamVersion, differences, fingerprint, needsReview, report, publish, MARKER, REPOSITORY } from "../scripts/check-upstream.mjs";

const source = { version: "1234567890", uiSha256: "a".repeat(64), url: "https://example.test/manifest" };
const baseline = { sources: { Steam: source } };
const current = { Steam: { ...source } };
const runUrl = `https://github.com/${REPOSITORY}/actions/runs/1`;
const args = { token: "test-token", baseline, current, checks: "success", runUrl };

function api(pages = [[]]) {
  const calls = [];
  return { calls, request: async (url, options = {}) => {
    assert.ok(url.startsWith(`https://api.github.com/repos/${REPOSITORY}/`));
    calls.push({ url, ...options, payload: options.body ? JSON.parse(options.body) : undefined });
    const data = options.method === "POST" && !url.endsWith("/comments")
      ? { number: 2, html_url: "https://example.test/issue/2" }
      : options.method ? {} : pages.shift();
    assert.notEqual(data, undefined, "Unexpected additional API request");
    return { json: async () => data };
  } };
}

test("Steam monitor parses the current runtime's build and UI digest", () => {
  const parsed = steamVersion(`"steamrt64"\n{\n"version" "1234567890"\n"steamui_websrc_all" { "file" "ui.zip" "sha2" "${"a".repeat(64)}" }\n}`);
  assert.equal(parsed.version, source.version);
  assert.equal(parsed.uiSha256, source.uiSha256);
});

test("missing, partial and legacy manifests cannot silently advance the baseline", () => {
  for (const text of ["", '"steamrt64" { "nested" { "version" "1234567890" }}',
    '"ubuntu12" { "version" "1234567890" }', '"steamrt64" { "version" "1234567890" }'])
    assert.throws(() => steamVersion(text));
});

test("detects a changed UI digest even when the advertised build stays the same", () => {
  assert.equal(differences(baseline.sources, current).length, 0);
  assert.equal(differences(baseline.sources, { Steam: { ...source, uiSha256: "b".repeat(64) } }).length, 1);
});

test("fingerprints ignore object order and include dependency versions and check failures", () => {
  const a = { Steam: source, Decky: { version: "v1.0.0" } };
  assert.equal(fingerprint(a, "success"), fingerprint({ Decky: a.Decky, Steam: source }, "success"));
  assert.notEqual(fingerprint(a, "success"), fingerprint(a, "failure"));
  assert.notEqual(fingerprint(a, "success"), fingerprint({ ...a, Decky: { version: "v1.1.0" } }, "success"));
  assert.equal(needsReview([], "failure"), true);
  assert.equal(needsReview([], "success"), false);
});

test("unchanged healthy upstreams create no issue or comments", async () => {
  const mock = api();
  assert.equal((await publish({ ...args, apiRequest: mock.request })).action, "unchanged");
  assert.equal(mock.calls.length, 1);
  assert.equal(mock.calls[0].method, undefined);
});

test("a failed check creates a review even without an upstream version change", async () => {
  const mock = api();
  const result = await publish({ ...args, checks: "failure", apiRequest: mock.request });
  assert.equal(result.action, "created");
  assert.equal(mock.calls[1].payload.title, "Upstream compatibility review");
  assert.match(mock.calls[1].payload.body, /not a confirmed regression/);
});

test("a repeated snapshot preserves review checkboxes and sends no duplicate notifications", async () => {
  const changed = { Steam: { ...source, version: "1234567891" } };
  const body = report(baseline, changed, "success", runUrl).replace("- [ ] Review", "- [x] Review");
  const mock = api([[{ number: 4, body, html_url: "https://example.test/4" }]]);
  assert.equal((await publish({ ...args, current: changed, apiRequest: mock.request })).action, "unchanged");
  assert.equal(mock.calls.length, 1);
});

test("new inputs update one existing review and add one change comment", async () => {
  const mock = api([[{ number: 4, body: MARKER, html_url: "https://example.test/4" }]]);
  assert.equal((await publish({ ...args, checks: "failure", apiRequest: mock.request })).action, "updated");
  assert.deepEqual(mock.calls.map(c => c.method ?? "GET"), ["GET", "PATCH", "POST"]);
  assert.ok(mock.calls[2].url.endsWith("/4/comments"));
});

test("does not mistake a pull request for the monitor issue and searches later pages", async () => {
  const body = report(baseline, current, "failure", runUrl);
  const page = Array.from({ length: 100 }, () => ({ pull_request: {}, body: MARKER }));
  const mock = api([page, [{ number: 9, body, html_url: "https://example.test/9" }]]);
  assert.equal((await publish({ ...args, checks: "failure", apiRequest: mock.request })).action, "unchanged");
  assert.equal(mock.calls.length, 2);
  assert.ok(mock.calls[1].url.endsWith("page=2"));
});

test("a review closes only when current versions match the deliberately reviewed baseline and checks pass", async () => {
  const mock = api([[{ number: 4, body: MARKER }]]);
  assert.equal((await publish({ ...args, apiRequest: mock.request })).action, "closed");
  assert.equal(mock.calls[1].payload.state, "closed");
  const changedMock = api([[{ number: 4, body: MARKER }]]);
  await publish({ ...args, current: { Steam: { ...source, version: "1234567891" } }, apiRequest: changedMock.request });
  assert.equal(changedMock.calls.some(c => c.payload?.state === "closed"), false);
});

test("API and source failures propagate instead of reporting a false healthy result", async () => {
  await assert.rejects(() => publish({ ...args, apiRequest: async () => { throw Error("offline"); } }), /offline/);
  await assert.rejects(() => publish({ ...args, token: "" }), /GITHUB_TOKEN/);
});
