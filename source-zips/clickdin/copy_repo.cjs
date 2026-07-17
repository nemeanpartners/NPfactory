const fs = require('fs');
const path = require('path');

function copyRecursiveSync(src, dest, ignoreList = []) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest);
    }
    fs.readdirSync(src).forEach((childItemName) => {
      if (ignoreList.includes(childItemName)) return;
      copyRecursiveSync(path.join(src, childItemName),
                        path.join(dest, childItemName), ignoreList);
    });
  } else {
    // Specifically ignore src/pages/Login.tsx to keep our changes
    if (dest === path.join('.', 'src', 'pages', 'Login.tsx')) {
        console.log('Skipping Login.tsx to preserve changes');
        return;
    }
    fs.copyFileSync(src, dest);
  }
}

copyRecursiveSync('./repo-clone', '.', ['.git', 'node_modules', 'dist']);
console.log('Copy complete!');
