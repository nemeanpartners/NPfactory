import { execSync } from 'child_process';

try {
  // Move .git so we can run git diff
  execSync('cp -r repo-clone/.git ./.git');
  const diff = execSync('git status', {encoding: 'utf8'});
  console.log(diff);
} catch (e) {
  console.log(e);
}
