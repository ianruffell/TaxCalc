import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const targetDir = join(root, "www");
const filesToCopy = ["index.html", "salary.html", "styles.css", "app.js", "salary.js", "favicon.svg"];

if (existsSync(targetDir)) {
  rmSync(targetDir, { recursive: true, force: true });
}

mkdirSync(targetDir, { recursive: true });

for (const file of filesToCopy) {
  cpSync(join(root, file), join(targetDir, file));
}

console.log(`Copied ${filesToCopy.length} web assets into ${targetDir}`);
