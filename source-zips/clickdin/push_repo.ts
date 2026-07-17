import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error("No GITHUB_TOKEN found");
  process.exit(1);
}

try {
  // Ensure the files in our working directory are copied back to repo-clone
  fs.copyFileSync('./src/pages/Login.tsx', './repo-clone/src/pages/Login.tsx');
  fs.copyFileSync('./public/clickdin-logo.svg', './repo-clone/public/clickdin-logo.svg');

  execSync('git config --global user.email "bot@aistudio.com"');
  execSync('git config --global user.name "AI Studio Bot"');
  
  // Set the remote URL with the token
  const remoteUrl = `https://${token}@github.com/nemeanpartners/CLICKIN.git`;
  try {
    execSync(`git -C ./repo-clone remote set-url origin ${remoteUrl}`);
  } catch (e) {
    execSync(`git -C ./repo-clone remote add origin ${remoteUrl}`);
  }

  // Add and commit
  execSync('git -C ./repo-clone add .', { stdio: 'inherit' });
  try {
    execSync('git -C ./repo-clone commit -m "Update login page and logo"', { stdio: 'inherit' });
  } catch(e) {
    console.log("No changes to commit or commit failed");
  }

  // Find the current branch
  const branch = execSync('git -C ./repo-clone rev-parse --abbrev-ref HEAD').toString().trim();
  console.log(`Pushing to branch: ${branch}`);

  // Push
  execSync(`git -C ./repo-clone push -u origin ${branch}`, { stdio: 'inherit' });
  console.log("Push successful!");
} catch (e) {
  console.error("Error during push");
  console.error(e.toString());
  if (e.stdout) console.error(e.stdout.toString());
  if (e.stderr) console.error(e.stderr.toString());
}
