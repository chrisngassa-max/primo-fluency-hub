import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const SYNC = 'sync/captcf-travail';
export const ORIGIN = 'https://github.com/chrisngassa-max/primo-fluency-hub.git';
export const ESSENTIAL = ['package.json', 'package-lock.json', 'src/App.tsx', 'supabase/config.toml', 'scripts/sync/captcf-photo.mjs', 'docs/handoffs/CAPTCF_PHOTO_COMPLETE_2026_10_18.md'];
const PRIVATE = 'docs/fichiers oral/A2/louise_musique_et_ville.mp3';
const PRIVATE_HASH = 'b880b3c77f980676858ba05e71e7f3d435e1d8074a633b248d9ce90503d102db';
export function git(root, args, options = {}) {
  const r = cp.spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024, ...options });
  if (r.status !== 0 || r.error) throw Error(`git ${args.join(' ')} : ${r.error?.message || r.stderr || r.stdout} (code ${r.status})`);
  return r.stdout.trimEnd();
}
export function assertBranch(branch) {
  if (!branch || ['main', 'master', 'HEAD', SYNC].includes(branch) || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch) || branch.includes('..')) throw Error(`Branche métier refusée : ${branch}`);
}
export function snapshot(root) {
  const branch = git(root, ['branch', '--show-current']); assertBranch(branch);
  const dirty = git(root, ['status', '--porcelain=v2', '--untracked-files=no']);
  if (dirty) throw Error(`Index/worktree suivi non propre :\n${dirty}`);
  const files = git(root, ['ls-files', '-z']).split('\0').filter(Boolean);
  for (const f of ESSENTIAL) if (!files.includes(f)) throw Error(`Fichier essentiel absent : ${f}`);
  return { branch, head: git(root, ['rev-parse', 'HEAD']), tree: git(root, ['rev-parse', 'HEAD^{tree}']), trackedFiles: files.length, essentialFiles: ESSENTIAL };
}
export function assertSnapshot(actual, expected) {
  for (const k of ['branch', 'head', 'tree', 'trackedFiles']) if (actual[k] !== expected[k]) throw Error(`PHOTO DIFFERENTE : ${k} = ${actual[k]}, attendu ${expected[k]}`);
}
function remoteSha(root, branch) {
  const line = git(root, ['ls-remote', '--heads', 'origin', `refs/heads/${branch}`]);
  return line.split(/\s+/)[0];
}
function assertOrigin(root, expected) {
  for (const args of [['remote', 'get-url', 'origin'], ['remote', 'get-url', '--push', 'origin']]) if (git(root, args) !== expected) throw Error('Remote CapTCF inattendu ; aucun push');
}
export function checkUntracked(root) {
  const files = git(root, ['ls-files', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
  if (files.length) throw Error(`Fichiers non suivis non classés :\n${files.join('\n')}`);
}
function privateFileCheck(root) {
  const f = path.join(root, PRIVATE);
  if (!fs.existsSync(f)) throw Error(`Asset privé autorisé manquant : ${PRIVATE}`);
  if (crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') !== PRIVATE_HASH) throw Error('Empreinte Louise différente ; aucun transfert');
}
export function transmit(root, { expectedOrigin = ORIGIN, privateCheck = true, evidenceDir } = {}) {
  assertOrigin(root, expectedOrigin); checkUntracked(root);
  const photo = snapshot(root); if (privateCheck) privateFileCheck(root);
  git(root, ['fetch', 'origin', '--prune']);
  let previous;
  try { previous = JSON.parse(git(root, ['show', `origin/${SYNC}:CAPTCF_REPRISE.json`])); } catch { previous = null; }
  const changes = git(root, ['log', '--format=%H %s', '--not', '--remotes=origin', '--branches']);
  const outgoing = git(root, ['rev-list', '--reverse', photo.head, '--not', '--remotes=origin']).split('\n').filter(Boolean);
  git(root, ['push', 'origin', `refs/heads/${photo.branch}:refs/heads/${photo.branch}`]);
  if (remoteSha(root, photo.branch) !== photo.head) throw Error('SHA métier distant différent : transmission invalide');
  const now = new Date().toISOString();
  const detailPath = path.join(root, 'docs/handoffs/photo-2026-10-18/ETAT.json');
  const details = fs.existsSync(detailPath) ? JSON.parse(fs.readFileSync(detailPath, 'utf8')) : null;
  const manifest = { schemaVersion: 2, project: 'CapTCF', ...photo, capturedAt: now, previousTransmission: previous, outgoingCommits: outgoing, domains: ['authentification-consentements', 'assistants-accueil-pédagogique', 'parcours-diagnostics-progression', 'exercices-banques', 'devoirs', 'séances-groupes', 'présences-attestations', 'studio-audio-différenciation', 'bilans-résultats', 'formateur', 'élève', 'Edge', 'migrations-SQL', 'tests', 'synchronisation', 'documentation-handoffs'], validationReport: 'docs/handoffs/CAPTCF_PHOTO_COMPLETE_2026_10_18.md', validation: details, localBranchHistoryBeforePush: changes, nonGit: ['secrets/.env', 'node_modules', 'dist', 'caches', 'preuves locales', 'assets privés et supports non autorisés', 'services locaux', 'base Supabase distante'], privateAssets: { whitelist: [PRIVATE], sha256: { [PRIVATE]: PRIVATE_HASH }, repo: 'chrisngassa-max/captcf-private-assets', restoredSeparately: true } };
  const reprise = { schemaVersion: 2, project: 'CapTCF', syncBranch: SYNC, metierBranch: photo.branch, metierHead: photo.head, metierTree: photo.tree, trackedFiles: photo.trackedFiles, transmittedAt: now, transmittedFrom: os.hostname(), neverMergeToMain: true, photoManifest: 'CAPTCF_PHOTO.json', privateAssets: { enabled: true, repo: 'chrisngassa-max/captcf-private-assets', whitelist: [PRIVATE] } };
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'captcf-photo-'));
  let commit;
  try {
    const env = { ...process.env, GIT_INDEX_FILE: path.join(temp, 'index') };
    const run = args => git(root, args, { env });
    run(['read-tree', photo.head]);
    for (const [name, value] of Object.entries({ 'CAPTCF_REPRISE.json': reprise, 'CAPTCF_PHOTO.json': manifest })) {
      const f = path.join(temp, name); fs.writeFileSync(f, JSON.stringify(value, null, 2) + '\n');
      const blob = run(['hash-object', '-w', f]);
      run(['update-index', '--add', '--cacheinfo', `100644,${blob},${name}`]);
    }
    const tree = run(['write-tree']);
    let prior; try { prior = git(root, ['rev-parse', `refs/remotes/origin/${SYNC}`]); } catch { prior = null; }
    const parents = prior && prior !== photo.head ? ['-p', prior, '-p', photo.head] : ['-p', photo.head];
    commit = git(root, ['commit-tree', tree, ...parents, '-m', `captcf-transmit: photo complète ${photo.head} ${now}`]);
    const modified = git(root, ['diff', '--name-only', photo.head, commit]).split('\n').sort();
    if (JSON.stringify(modified) !== JSON.stringify(['CAPTCF_PHOTO.json', 'CAPTCF_REPRISE.json'])) throw Error('Enveloppe inattendue');
    // The refspec is explicit. No main, force, reset, checkout or real-index mutation.
    git(root, ['push', 'origin', `${commit}:refs/heads/${SYNC}`]);
    if (remoteSha(root, SYNC) !== commit) throw Error('SHA sync distant différent');
    git(root, ['update-ref', `refs/heads/${SYNC}`, commit]);
    assertSnapshot(snapshot(root), photo);
    if (evidenceDir) { fs.mkdirSync(evidenceDir, { recursive: true }); fs.writeFileSync(path.join(evidenceDir, 'TRANSMISSION.json'), JSON.stringify({ ...manifest, syncSha: commit, transmittedCommits: outgoing.length }, null, 2)); }
    return { ...photo, syncSha: commit, transmittedCommits: outgoing.length };
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
export function receive(root, { expectedOrigin = ORIGIN } = {}) {
  assertOrigin(root, expectedOrigin);
  if (git(root, ['status', '--porcelain=v2', '--untracked-files=no'])) throw Error('Travail suivi local présent ; réception refusée');
  git(root, ['fetch', 'origin', '--prune']);
  // A single-branch clone does not fetch sync through its default refspec.
  git(root, ['fetch', 'origin', `refs/heads/${SYNC}:refs/remotes/origin/${SYNC}`]);
  const reprise = JSON.parse(git(root, ['show', `origin/${SYNC}:CAPTCF_REPRISE.json`]));
  const expected = JSON.parse(git(root, ['show', `origin/${SYNC}:CAPTCF_PHOTO.json`]));
  assertBranch(reprise.metierBranch);
  if (expected.project !== 'CapTCF' || reprise.project !== 'CapTCF' || expected.branch !== reprise.metierBranch || expected.head !== reprise.metierHead || expected.tree !== reprise.metierTree || expected.trackedFiles !== reprise.trackedFiles) throw Error('Manifestes incohérents');
  if (remoteSha(root, expected.branch) !== expected.head) throw Error('La branche distante a changé depuis la photo ; demander une nouvelle transmission');
  git(root, ['fetch', 'origin', `refs/heads/${expected.branch}:refs/remotes/origin/${expected.branch}`]);
  let exists = false; try { git(root, ['show-ref', '--verify', `refs/heads/${expected.branch}`]); exists = true; } catch {}
  if (exists) { git(root, ['switch', expected.branch]); git(root, ['merge', '--ff-only', expected.head]); }
  else git(root, ['switch', '-c', expected.branch, '--track', `origin/${expected.branch}`]);
  assertSnapshot(snapshot(root), expected);
  return expected;
}
export function restorePrivate(root) {
  const slug = 'chrisngassa-max/captcf-private-assets';
  const check = cp.spawnSync('gh', ['repo', 'view', slug, '--json', 'isPrivate'], { encoding: 'utf8', windowsHide: true });
  if (check.status !== 0 || !JSON.parse(check.stdout).isPrivate) throw Error('Confidentialité du dépôt privé non vérifiée');
  const dir = path.join(process.env.LOCALAPPDATA, 'CapTCF-Sync', 'captcf-private-assets');
  if (!fs.existsSync(path.join(dir, '.git'))) git(root, ['clone', `https://github.com/${slug}.git`, dir]);
  assertOrigin(dir, `https://github.com/${slug}.git`);
  if (git(dir, ['status', '--porcelain'])) throw Error('Travail local dans les assets privés ; aucun écrasement');
  git(dir, ['pull', '--ff-only']); git(dir, ['lfs', 'pull', '--include', PRIVATE]);
  const source = path.join(dir, PRIVATE), dest = path.join(root, PRIVATE);
  if (crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex') !== PRIVATE_HASH) throw Error('Asset privé distant différent');
  if (fs.existsSync(dest)) privateFileCheck(root);
  else { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(source, dest, fs.constants.COPYFILE_EXCL); privateFileCheck(root); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [action, rootArg] = process.argv.slice(2), root = path.resolve(rootArg || '.');
    let result;
    if (action === 'Transmettre') result = transmit(root, { evidenceDir: path.join(root, '.local-security-evidence', 'photo-2026-10-18') });
    else if (action === 'Recevoir') { result = receive(root); restorePrivate(root); }
    else if (action === 'Verifier') result = snapshot(root);
    else throw Error('Action attendue : Transmettre, Recevoir ou Verifier');
    console.log(JSON.stringify(result, null, 2)); console.log(`RESULTAT: ${action.toLowerCase()} termine`);
  } catch (e) { console.error(`BLOCAGE: ${e.message}`); process.exitCode = 1; }
}
