import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const workspaceRoot = process.cwd();
const extRoot = path.join(workspaceRoot, "CareerPilotLinkedInExtension");
const releaseDir = path.join(extRoot, "release");

if (!fs.existsSync(releaseDir)) {
  fs.mkdirSync(releaseDir, { recursive: true });
}

const manifestPath = path.join(extRoot, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const version = manifest.version || "3.12.0";
console.log(`Packaging extension version v${version}...`);

const stagingDir = path.join(workspaceRoot, ".ext_staging_release");
if (fs.existsSync(stagingDir)) {
  fs.rmSync(stagingDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingDir, { recursive: true });

function copyRecursive(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Copy manifest.json
fs.copyFileSync(manifestPath, path.join(stagingDir, "manifest.json"));

// 2. Copy icons/
copyRecursive(path.join(extRoot, "icons"), path.join(stagingDir, "icons"));

// 3. Copy src/
copyRecursive(path.join(extRoot, "src"), path.join(stagingDir, "src"));

// Target zip file
const zipName = `AutoApplyCV-extension-v${version}.zip`;
const zipPath = path.join(releaseDir, zipName);
if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

// Compress using PowerShell Compress-Archive
const psCommand = `powershell -NoProfile -Command "Compress-Archive -Path '${stagingDir}\\*' -DestinationPath '${zipPath}' -CompressionLevel Optimal"`;
console.log(`Creating zip archive: ${zipPath}...`);
execSync(psCommand, { stdio: "inherit" });

fs.rmSync(stagingDir, { recursive: true, force: true });

const stats = fs.statSync(zipPath);
console.log(`\nSuccessfully created: ${zipName} (${(stats.size / 1024).toFixed(1)} KB)`);
console.log(`Path: ${zipPath}`);
