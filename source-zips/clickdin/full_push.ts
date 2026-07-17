import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error("No GITHUB_TOKEN found");
  process.exit(1);
}

try {
  execSync('rm -rf to_push && git clone https://' + token + '@github.com/nemeanpartners/CLICKIN.git to_push', { stdio: 'inherit' });
  
  execSync('cp -a src/. to_push/src/', { stdio: 'inherit' });
  execSync('cp -a public/. to_push/public/', { stdio: 'inherit' });
  execSync('cp package.json to_push/', { stdio: 'inherit' });
  execSync('cp vite.config.ts to_push/', { stdio: 'inherit' });
  execSync('cp index.html to_push/', { stdio: 'inherit' });

  execSync('git config --global user.email "bot@aistudio.com"');
  execSync('git config --global user.name "AI Studio Bot"');
  
  execSync('git -C ./to_push add .', { stdio: 'inherit' });
  try {
    execSync('git -C ./to_push commit -m "Update from AI Studio"', { stdio: 'inherit' });
  } catch(e) {
    console.log("No changes to commit or commit failed");
  }

  const branch = execSync('git -C ./to_push rev-parse --abbrev-ref HEAD').toString().trim();
  console.log(`Pushing to branch: ${branch}`);

  execSync(`git -C ./to_push push origin ${branch}`, { stdio: 'inherit' });
  console.log("Push successful!");
} catch (e) {
  console.error("Error during push");
  console.error(e.toString());
}
