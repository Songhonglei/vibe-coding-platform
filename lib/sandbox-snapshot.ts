// This script runs inside the project sandbox and only inspects the workspace.
export const collectSource = String.raw`
  const fs = require('node:fs');
  const [output, excluded, safeEnv, byteLimit, fileLimit] = process.argv.slice(1);
  const excludedNames = new Set(JSON.parse(excluded));
  const safeEnvNames = new Set(JSON.parse(safeEnv));
  const files = [];
  let bytes = 0;
  function walk(dir) {
    for (const entry of fs.readdirSync(dir || '.', { withFileTypes: true })) {
      const name = entry.name;
      if (excludedNames.has(name) || name.startsWith('.vibe-snapshot-') ||
          (name.startsWith('.env') && !safeEnvNames.has(name)) ||
          /\.(pem|key|pfx|p12)$/i.test(name)) continue;
      const path = dir ? dir + '/' + name : name;
      if (entry.isDirectory()) walk(path);
      if (!entry.isFile()) continue;
      const stat = fs.lstatSync(path);
      if (!stat.isFile()) continue;
      if (files.length >= Number(fileLimit) || bytes + stat.size > Number(byteLimit)) {
        process.exit(42);
      }
      const fd = fs.openSync(path, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
      const content = Buffer.alloc(Math.min(stat.size + 1, Number(byteLimit) - bytes + 1));
      const size = fs.readSync(fd, content);
      fs.closeSync(fd);
      if (size > stat.size || bytes + size > Number(byteLimit)) process.exit(42);
      bytes += size;
      files.push({ path, data: content.subarray(0, size).toString('base64') });
    }
  }
  walk('');
  files.sort((a, b) => a.path.localeCompare(b.path));
  fs.writeFileSync(output, JSON.stringify(files), { flag: 'wx', mode: 0o600 });
`
