import { execSync } from 'child_process';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.error("No GITHUB_TOKEN found");
  process.exit(1);
}

try {
  // Use degit to just download the files, or git clone if git is available
  execSync(`npx -y degit https://${token}@github.com/nemeanpartners/CLICKIN repo-clone`, {stdio: 'inherit'});
  console.log("Clone successful!");
} catch (e) {
  console.error("Degit failed. Trying git clone...");
  try {
    execSync(`git clone https://${token}@github.com/nemeanpartners/CLICKIN repo-clone`, {stdio: 'inherit'});
  } catch (e2) {
    console.error("Git clone also failed.");
  }
}
