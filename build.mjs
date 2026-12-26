import { build } from "esbuild";
import fs from "node:fs";
const b64 = (f) => "data:image/png;base64," + fs.readFileSync(f).toString("base64");
fs.mkdirSync("site", { recursive: true });
fs.mkdirSync("site/pairs", { recursive: true });
fs.copyFileSync("nft/move/build.json", "site/pairs/build.json");
fs.copyFileSync("nft/art/traits.bin", "site/pairs/traits.bin");
for (const [entry, html, out] of [["src/site.js", "src/index.html", "site/index.html"], ["src/burn.js", "src/burn.html", "site/burn.html"], ["src/create.js", "src/create.html", "site/create.html"], ["src/pairs-admin.js", "src/pairs-admin.html", "site/pairs-admin.html"]]) {
  const r = await build({ entryPoints: [entry], bundle: true, minify: true, format: "iife", target: "es2020", write: false, legalComments: "none" });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
  const page = fs.readFileSync(html, "utf8").replaceAll("{{LOGO}}", b64("logo.png")).replaceAll("{{FAV}}", b64("fav.png")).replace("<!--APP-->", () => `<script>${js}</script>`);
  fs.writeFileSync(out, page);
  console.log(out, (page.length / 1024).toFixed(0) + " KB");
}
