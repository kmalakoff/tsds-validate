import spawn, { type SpawnError } from 'cross-spawn-cb';
import fs from 'fs';
import { bind } from 'node-version-call';
import path from 'path';
import Queue from 'queue-cb';
import resolveBin from 'resolve-bin-sync';
import format from 'tsds-biome';
import build from 'tsds-build';
import { type CommandCallback, type CommandOptions, loadConfig } from 'tsds-lib';
import docs from 'tsds-typedoc';
import url from 'url';

const major = +process.versions.node.split('.')[0];
// `node -e`, `node -p` and stdin scripts define require and __filename as globals, so a typeof check alone
// sends the ESM build down the CJS branch there; only the CJS build has module-scoped bindings that differ from the globals.
const __dirname = path.dirname(typeof __filename !== 'undefined' && __filename !== global.__filename ? __filename : url.fileURLToPath(import.meta.url));
const dist = path.join(__dirname, '..');

// Checks src and test as the repo's tsconfig.json includes them; typescript is the copy tsds-build installs.
function typeCheck(cwd: string, options: CommandOptions, callback: CommandCallback) {
  const config = loadConfig(options);
  if (!config) {
    console.log('tsds: no config. Skipping');
    return callback();
  }
  if (!fs.existsSync(path.join(cwd, 'tsconfig.json'))) return callback();
  try {
    const tsc = resolveBin('typescript', 'tsc');
    spawn(tsc, ['--noEmit', '-p', 'tsconfig.json', '--pretty', 'false'], { ...options, cwd, stdio: 'pipe', encoding: 'utf8' }, (err?: Error | null) => {
      if (!err) return callback();
      const spawnErr = err as SpawnError;
      callback(new Error(`Type check failed:\n${((spawnErr.stdout as string | undefined) || '').trim() || err.message}`));
    });
  } catch (err) {
    callback(err instanceof Error ? err : new Error(String(err)));
  }
}

function run(args: string[], options: CommandOptions, callback: CommandCallback) {
  try {
    const depcheck = resolveBin('depcheck');
    const sortPackageJSON = resolveBin('sort-package-json');
    const cwd = (options.cwd as string) || process.cwd();
    const spawnOptions = { ...options, encoding: 'utf8' as BufferEncoding };

    const queue = new Queue(1);
    queue.defer(format.bind(null, args, options));
    queue.defer(build.bind(null, args, options));
    queue.defer(typeCheck.bind(null, cwd, options));
    queue.defer(spawn.bind(null, sortPackageJSON, [], spawnOptions));
    queue.defer(spawn.bind(null, depcheck, [], spawnOptions));
    queue.defer(docs.bind(null, args, options));
    queue.await((err?: Error | null) => {
      if (err) {
        const spawnErr = err as SpawnError;
        const errorMessage = (spawnErr.stderr as string | undefined) || err.message || err.toString() || 'Validation failed';
        return callback(new Error(errorMessage));
      }
      callback();
    });
  } catch (err) {
    return callback(err instanceof Error ? err : new Error(String(err)));
  }
}

type commandFunction = (args: string[], options: CommandOptions, callback: CommandCallback) => void;

const worker = (major >= 20 ? run : bind('>=20', path.join(dist, 'cjs', 'command.js'), { callbacks: true })) as commandFunction;

export default function publish(args: string[], options: CommandOptions, callback: CommandCallback) {
  worker(args, options, callback);
}
