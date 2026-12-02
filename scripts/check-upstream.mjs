import { readFile, writeFile, appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const REPOSITORY = "WondrousAtelier/decky-animated-header-avatar";
export const MARKER = "<!-- animated-header-avatar-compatibility-monitor -->";
const API = "https://api.github.com";
const STEAM = "https://client-update.steamstatic.com/steam_client_steamrt64";
const PACKAGES = ["@decky/api", "@decky/ui", "@decky/rollup"];

export function steamVersion(text) {
  const version = /^\s*"steamrt64"\s*\{\s*"version"\s*"(\d{9,12})"/.exec(text)?.[1];
  const ui = /"steamui_websrc_all"\s*\{[^}]*?"sha2"\s*"([a-f0-9]{64})"/.exec(text)?.[1];
  if (!version || !ui) throw new Error("Unrecognised Steam runtime manifest; baseline was not advanced");
  return { version, uiSha256: ui, url: STEAM };
}

export function differences(baseline, current) {
  return Object.entries(current).flatMap(([name, value]) => {
    const previous = baseline[name];
    return previous?.version === value.version && previous?.uiSha256 === value.uiSha256
      ? [] : [{ name, previous: previous?.version ?? "not recorded", ...value }];
  });
}

export function fingerprint(current, checks) {
  return JSON.stringify({ sources: Object.fromEntries(Object.entries(current).sort().map(([name, s]) =>
    [name, { version: s.version, ...(s.uiSha256 ? { uiSha256: s.uiSha256 } : {}) }])), checks });
}

export function needsReview(changes, checks) {
  return changes.length > 0 || checks !== "success";
}

export function report(baseline, current, checks, runUrl) {
  const changes = differences(baseline.sources, current);
  return `${MARKER}\n<!-- snapshot:${Buffer.from(fingerprint(current, checks)).toString("base64")} -->\n\n` +
    "## Upstream compatibility review\n\n" +
    "This is a compatibility check, not a confirmed regression or a live Steam Deck certification.\n\n" +
    "| Source | Reviewed baseline | Current upstream |\n| --- | --- | --- |\n" +
    Object.entries(current).map(([name, source]) =>
      `| ${name} | ${baseline.sources[name]?.version ?? "not recorded"} | [${source.version}](${source.url}) |`).join("\n") +
    `\n\nAutomated checks: **${checks}**. [Check logs](${runUrl}).\n\n` +
    (changes.length ? "Changed upstream sources: " + changes.map(c => c.name).join(", ") + ".\n\n" : "No upstream version change was detected.\n\n") +
    "- [ ] Review upstream release notes and any failed locked/latest-library checks.\n" +
    "- [ ] Test on Steam Deck: header animation, Home/Library navigation, profile/frame changes, game return, disable/unload and resource cleanup.\n" +
    "- [ ] Prepare and test any necessary fix; use a draft PR until live validation is complete.\n" +
    "- [ ] Record the tested environment in VALIDATION.md before updating compatibility/upstreams.json.\n\n" +
    "The monitor never updates Steam or Decky, installs a plugin, or publishes a release. " +
    "The latest-library job tests an isolated dependency update; it does not change the pinned dependencies.\n";
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000), headers: {
    "User-Agent": "Animated-Header-Avatar-Compatibility", ...options.headers,
  } });
  if (!response.ok) throw new Error(`Request failed (${response.status}): ${url}`);
  return response;
}

export async function collect() {
  const [decky, steam, ...packages] = await Promise.all([
    request(`${API}/repos/SteamDeckHomebrew/decky-loader/releases/latest`, process.env.GITHUB_TOKEN
      ? { headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } } : {}).then(r => r.json()),
    request(STEAM).then(r => r.text()).then(steamVersion),
    ...PACKAGES.map(name => request(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`).then(r => r.json())),
  ]);
  if (decky.draft || decky.prerelease || !/^v?\d+\.\d+\.\d+$/.test(decky.tag_name))
    throw new Error("Unrecognised stable Decky release");
  const result = {
    "Decky Loader": { version: decky.tag_name, url: `https://github.com/SteamDeckHomebrew/decky-loader/releases/tag/${encodeURIComponent(decky.tag_name)}` },
    "Steam stable (steamrt64)": steam,
  };
  packages.forEach((pkg, i) => {
    if (!/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(pkg.version)) throw new Error("Unrecognised package version");
    result[PACKAGES[i]] = { version: pkg.version, url: `https://www.npmjs.com/package/${PACKAGES[i]}/v/${pkg.version}` };
  });
  return result;
}

export async function publish({ token, current, baseline, checks, runUrl, apiRequest = request }) {
  if (!token) throw new Error("GITHUB_TOKEN is required to maintain the compatibility issue");
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" };
  let issue;
  for (let page = 1; ; page++) {
    const items = await (await apiRequest(`${API}/repos/${REPOSITORY}/issues?state=open&per_page=100&page=${page}`, { headers })).json();
    issue = items.find(item => !item.pull_request && item.body?.includes(MARKER));
    if (issue || items.length < 100) break;
  }
  const body = report(baseline, current, checks, runUrl);
  if (!needsReview(differences(baseline.sources, current), checks)) {
    // Closing a review requires a deliberately advanced, live-tested baseline.
    if (issue) await apiRequest(`${API}/repos/${REPOSITORY}/issues/${issue.number}`, {
      method: "PATCH", headers, body: JSON.stringify({ state: "closed", state_reason: "completed" }),
    });
    return { action: issue ? "closed" : "unchanged", url: issue?.html_url };
  }
  if (!issue) {
    const created = await (await apiRequest(`${API}/repos/${REPOSITORY}/issues`, { method: "POST", headers,
      body: JSON.stringify({ title: "Upstream compatibility review", body, assignees: ["WondrousAtelier"] }) })).json();
    return { action: "created", url: created.html_url };
  }
  const snapshot = body.match(/<!-- snapshot:[^\n]+ -->/)?.[0];
  if (snapshot && issue.body.includes(snapshot)) return { action: "unchanged", url: issue.html_url };
  await apiRequest(`${API}/repos/${REPOSITORY}/issues/${issue.number}`, { method: "PATCH", headers, body: JSON.stringify({ body }) });
  await apiRequest(`${API}/repos/${REPOSITORY}/issues/${issue.number}/comments`, { method: "POST", headers,
    body: JSON.stringify({ body: `Compatibility inputs or check results changed. [Latest checks](${runUrl}).\n\n` +
      Object.entries(current).map(([name, source]) => `- ${name}: ${source.version}`).join("\n") + `\n- Automated checks: ${checks}` }) });
  return { action: "updated", url: issue.html_url };
}

async function main() {
  const args = process.argv.slice(2);
  const baseline = JSON.parse(await readFile(new URL("../compatibility/upstreams.json", import.meta.url), "utf8"));
  const current = await collect();
  const checks = process.env.CHECKS_RESULT ?? "not run locally";
  const runUrl = process.env.GITHUB_RUN_ID ? `https://github.com/${REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : `https://github.com/${REPOSITORY}/actions`;
  const body = report(baseline, current, checks, runUrl);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, body);
  if (args.includes("--snapshot")) await writeFile(args[args.indexOf("--snapshot") + 1], JSON.stringify({ sources: current }, null, 2) + "\n");
  if (args.includes("--dry-run")) { console.log(body); return; }
  if (process.env.GITHUB_REPOSITORY !== REPOSITORY) throw new Error("This monitor only maintains its own repository");
  console.log(await publish({ token: process.env.GITHUB_TOKEN, baseline, current, checks, runUrl }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
