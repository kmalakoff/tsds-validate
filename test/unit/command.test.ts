// remove NODE_OPTIONS to not interfere with tests
delete process.env.NODE_OPTIONS;

import assert from 'assert';
import fs from 'fs';
import { linkModule, unlinkModule } from 'module-link-unlink';
import path from 'path';
import Queue from 'queue-cb';
import * as resolve from 'resolve';
import { installGitRepo } from 'tsds-lib-test';
import url from 'url';

const resolveSync = (resolve.default ?? resolve).sync;

import validate from 'tsds-validate';

const __dirname = path.dirname(typeof __filename !== 'undefined' ? __filename : url.fileURLToPath(import.meta.url));

const GITS = ['https://github.com/kmalakoff/fetch-http-message.git'];

function addTests(repo: string) {
  const repoName = path.basename(repo, path.extname(repo));
  describe(repoName, () => {
    const modulePath = fs.realpathSync(path.join(__dirname, '..', '..'));
    const dest = path.join(modulePath, '.cache', repoName);
    const modulePackage = JSON.parse(fs.readFileSync(path.join(modulePath, 'package.json'), 'utf8'));
    const nodeModules = path.join(dest, 'node_modules');
    const deps = { ...(modulePackage.dependencies || {}), ...(modulePackage.peerDependencies || {}) };

    before((cb) => {
      installGitRepo(repo, dest, (err?: Error | null): void => {
        if (err) return cb(err);

        const queue = new Queue();
        queue.defer((cb) => linkModule(modulePath, nodeModules, (err) => cb(err)));
        for (const dep in deps) queue.defer((cb) => linkModule(path.dirname(resolveSync(`${dep}/package.json`)), nodeModules, (err) => cb(err)));
        queue.await(cb);
      });
    });
    after((cb) => {
      const queue = new Queue();
      queue.defer((cb) => unlinkModule(modulePath, nodeModules, (err) => cb(err)));
      for (const dep in deps) queue.defer((cb) => unlinkModule(path.dirname(resolveSync(`${dep}/package.json`)), nodeModules, (err) => cb(err)));
      queue.await(cb);
    });

    describe('happy path', () => {
      it('validate', (done) => {
        // validate runs: format, build, type check, sort-package-json, depcheck, docs
        validate([], { cwd: dest }, (err?: Error | null): void => {
          if (err) return done(err);

          // Verify dist and docs folders were created
          assert.ok(fs.existsSync(path.join(dest, 'dist')), 'dist folder should exist');
          assert.ok(fs.existsSync(path.join(dest, 'docs')), 'docs folder should exist');
          done();
        });
      });

      it('fails with the compiler errors when a test does not type-check', (done) => {
        const file = path.join(dest, 'test', 'type-error.test.ts');
        fs.writeFileSync(file, "const value: number = 'not a number';\nexport default value;\n");
        validate([], { cwd: dest }, (err?: Error | null): void => {
          fs.unlinkSync(file);
          assert.ok(err, 'validate should fail');
          assert.ok(err.message.indexOf('type-error.test.ts') >= 0, err.message);
          assert.ok(err.message.indexOf('TS2322') >= 0, err.message);
          done();
        });
      });
    });
  });
}
describe('lib', () => {
  for (let i = 0; i < GITS.length; i++) {
    addTests(GITS[i]);
  }
});

describe('config-only package', () => {
  const modulePath = fs.realpathSync(path.join(__dirname, '..', '..'));
  const dest = path.join(modulePath, '.cache', 'tsds-config');

  before((cb) => installGitRepo('https://github.com/kmalakoff/tsds-config.git', dest, (err?: Error | null) => cb(err)));

  it('validates a package with no tsds config and no TypeScript sources', (done) => {
    validate([], { cwd: dest }, (err?: Error | null): void => {
      if (err) return done(err);
      assert.ok(!fs.existsSync(path.join(dest, 'dist')), 'nothing to build');
      done();
    });
  });
});
