import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error("No GITHUB_TOKEN found");
  process.exit(1);
}

try {
  execSync('cp -a src/. fresh-clone/src/', { stdio: 'inherit' });
  execSync('cp -a public/. fresh-clone/public/', { stdio: 'inherit' });
  execSync('cp package.json fresh-clone/', { stdio: 'inherit' });
  execSync('cp vite.config.ts fresh-clone/', { stdio: 'inherit' });
  execSync('cp index.html fresh-clone/', { stdio: 'inherit' });

  execSync('git config --global user.email "bot@aistudio.com"');
  execSync('git config --global user.name "AI Studio Bot"');
  
  execSync('git -C ./fresh-clone add .', { stdio: 'inherit' });
  try {
    execSync('git -C ./fresh-clone commit -m "Update login and password reset changes"', { stdio: 'inherit' });
  } catch(e) {
    console.log("No changes to commit or commit failed");
  }

  const branch = execSync('git -C ./fresh-clone rev-parse --abbrev-ref HEAD').toString().trim();
  console.log(`Pushing to branch: ${branch}`);

  execSync(`git -C ./fresh-clone push origin ${branch}`, { stdio: 'inherit' });
  console.log("Push successful!");
} catch (e) {
  console.error("Error during push");
  console.error(e.toString());
}
