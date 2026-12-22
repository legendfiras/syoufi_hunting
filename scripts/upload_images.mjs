import { readdirSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const root = path.resolve("public/images");
// Pass folder names to upload only those, e.g. `node scripts/upload_images.mjs dec04`.
const allDirs = ["knives", "categories", "apparel", "footwear", "gear", "dec04"];
const dirs = process.argv.length > 2 ? process.argv.slice(2) : allDirs;
const jobs = [];
for (const dir of dirs) {
  for (const name of readdirSync(path.join(root, dir))) {
    if (!name.toLowerCase().endsWith(".webp")) continue;
    jobs.push({
      key: `syoufi-uploads/${dir}/${name}`,
      file: path.join(root, dir, name),
      label: `${dir}/${name}`,
    });
  }
}

const failed = [];
let cursor = 0;
let done = 0;

function put(job) {
  return new Promise((resolve) => {
    const child = spawn(
      "npx",
      ["wrangler", "r2", "object", "put", job.key, `--file=${job.file}`, "--content-type=image/webp", "--remote"],
      { shell: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => {
      done += 1;
      if (code === 0) console.log(`ok ${done}/${jobs.length} ${job.label}`);
      else {
        failed.push(job.label);
        console.error(`fail ${job.label}\n${out.slice(-500)}`);
      }
      resolve();
    });
  });
}

const workers = Array.from({ length: 4 }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor];
    cursor += 1;
    await put(job);
  }
});

await Promise.all(workers);
if (failed.length) {
  console.error("Failed:", failed.join(", "));
  process.exit(1);
}
console.log(`Uploaded ${jobs.length} images`);
