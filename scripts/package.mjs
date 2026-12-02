import { readFile, mkdir, writeFile, readdir } from "node:fs/promises";
import JSZip from "jszip";
const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url)));
const zip = new JSZip();
const notices = (await readdir(new URL("../licenses/", import.meta.url))).filter(name => name.endsWith(".txt"));
for (const name of ["plugin.json", "package.json", "dist/index.js", "README.md", "VALIDATION.md", "REVIEW.md", "LICENSE", "AI_USAGE.md", "THIRD_PARTY_NOTICES.md", ...notices.map(name => `licenses/${name}`)]) {
  zip.file(`animated-header-avatar/${name}`, await readFile(new URL(`../${name}`, import.meta.url)));
}
await mkdir(new URL("../release/", import.meta.url), { recursive: true });
const output = new URL(`../release/animated-header-avatar-v${pkg.version}.zip`, import.meta.url);
await writeFile(output, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(output.pathname);
