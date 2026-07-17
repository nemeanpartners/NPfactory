import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error("No GITHUB_TOKEN found");
  process.exit(1);
}

try {
  // Ensure the files in our working directory are copied back to fresh-clone
  fs.copyFileSync('./src/pages/Login.tsx', './fresh-clone/src/pages/Login.tsx');
  fs.copyFileSync('./public/clickdin-logo.svg', './fresh-clone/public/clickdin-logo.svg');

  execSync('git config --global user.email "bot@aistudio.com"');
  execSync('git config --global user.name "AI Studio Bot"');
  
  // Add and commit
  execSync('git -C ./fresh-clone status', { stdio: 'inherit' });
  execSync('git -C ./fresh-clone add .', { stdio: 'inherit' });
  try {
    execSync('git -C ./fresh-clone commit -m "Update login page text and logo"', { stdio: 'inherit' });
  } catch(e) {
    console.log("No changes to commit or commit failed");
  }

  // Find the current branch
  const branch = execSync('git -C ./fresh-clone rev-parse --abbrev-ref HEAD').toString().trim();
  console.log(`Pushing to branch: ${branch}`);

  // Push
  // The remote already has the token because we just cloned it with the token
  execSync(`git -C ./fresh-clone push origin ${branch}`, { stdio: 'inherit' });
  console.log("Push successful!");
} catch (e) {
  console.error("Error during push");
  console.error(e.toString());
  if (e.stdout) console.error(e.stdout.toString());
  if (e.stderr) console.error(e.stderr.toString());
}
