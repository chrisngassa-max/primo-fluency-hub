import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { git, ESSENTIAL, assertBranch, snapshot, assertSnapshot, transmit, receive, SYNC } from './captcf-photo.mjs';

test('branches protégées, HEAD/tree/count et fichiers essentiels', () => {
  for (const name of ['main', 'master', 'HEAD', SYNC, '../main']) assert.throws(() => assertBranch(name));
  assert.throws(() => assertSnapshot({ head: 'a' }, { head: 'b' }));
});
test('transmission complète puis réception exacte, sans toucher main ou index', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'captcf-sync-test-'));
  try {
    const src = path.join(home, 'portable'), bare = path.join(home, 'remote.git'), dst = path.join(home, 'maison');
    fs.mkdirSync(src); git(src, ['init', '-b', 'codex/photo-fixture']);
    git(src, ['config', 'user.name', 'Fixture']); git(src, ['config', 'user.email', 'fixture@example.invalid']);
    git(src, ['init', '--bare', bare]); git(src, ['remote', 'add', 'origin', bare]);
    for (const f of ESSENTIAL) { fs.mkdirSync(path.dirname(path.join(src, f)), { recursive: true }); fs.writeFileSync(path.join(src, f), 'fixture\n'); }
    git(src, ['add', '.']); git(src, ['commit', '-m', 'fixture']);
    git(src, ['push', 'origin', 'HEAD:refs/heads/main']);
    const main = git(src, ['ls-remote', 'origin', 'refs/heads/main']);
    const a = transmit(src, { expectedOrigin: bare, privateCheck: false });
    assert.equal(a.transmittedCommits, 0); // The initial commit already exists on main in this isolated bare repo.
    assert.equal(git(src, ['ls-remote', 'origin', 'refs/heads/main']), main);
    assert.equal(git(src, ['diff', '--cached']), '');
    fs.writeFileSync(path.join(src, 'src/new.ts'), 'export const fixture=1;\n');
    assert.throws(() => transmit(src, { expectedOrigin: bare, privateCheck: false }), /non suivis/);
    git(src, ['add', 'src/new.ts']); assert.throws(() => snapshot(src), /non propre/);
    git(src, ['commit', '-m', 'new feature']);
    const b = transmit(src, { expectedOrigin: bare, privateCheck: false });
    assert.equal(b.transmittedCommits, 1); assert.notEqual(a.tree, b.tree);
    fs.mkdirSync(dst); git(dst, ['init']); git(dst, ['remote', 'add', 'origin', bare]);
    git(dst, ['config', 'remote.origin.fetch', '+refs/heads/codex/photo-fixture:refs/remotes/origin/codex/photo-fixture']);
    const received = receive(dst, { expectedOrigin: bare });
    assertSnapshot(snapshot(dst), received); assert.equal(received.head, b.head);
    assert.equal(git(src, ['ls-remote', 'origin', 'refs/heads/main']), main);
    fs.writeFileSync(path.join(dst, 'src/App.tsx'), 'dirty');
    assert.throws(() => receive(dst, { expectedOrigin: bare }), /Travail suivi/);
    git(src, ['remote', 'set-url', '--push', 'origin', path.join(home, 'missing.git')]);
    assert.throws(() => transmit(src, { expectedOrigin: bare, privateCheck: false }), /Remote/);
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
