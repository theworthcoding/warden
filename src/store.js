// Files in the developer's repository (specs/mcp-server.md sections 2 and 3).
// Every write takes the lock, re-reads, applies, and writes through a temporary file and rename.
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, lstatSync, readdirSync, rmdirSync, unlinkSync, appendFileSync, rmSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { randomBytes } from 'node:crypto';
import { catalog } from './catalog.js';

export const SCHEMA_VERSION = 1;
export const WAIVER_JOURNAL = 'lock.waiver.tmp';
const LOCK_STALE_MS = 30_000;
const LOCK_TOKEN = /^([1-9]\d*)\.[a-f0-9]+$/;

// The git work tree containing `dir` (a `.git` folder, or a `.git` file in a worktree), or null.
export function findRepo(dir) {
  let d = resolve(dir);
  for (;;) {
    if (existsSync(join(d, '.git'))) return d;
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
}

export class StateError extends Error {}
export class LockBusyError extends StateError {}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function abandoned(token, stat) {
  const pid = Number(LOCK_TOKEN.exec(token)?.[1]);
  if (!pid || Date.now() - stat.mtimeMs <= LOCK_STALE_MS) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return e.code === 'ESRCH';
  }
}

function readOptional(path) {
  try {
    return readFileSync(path);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return null;
  }
}

function syncDirectory(path) {
  const fd = openSync(path, 'r');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

export function emptyState() {
  return { schema_version: SCHEMA_VERSION, catalog_version: catalog().version, seq: 0, stages: {}, rules: {}, owed: [], could_shown: [] };
}

export function emptyLocal() {
  return { capabilities: {}, session: { count: 0 }, nags: {}, grants: [] };
}

export class Store {
  constructor(root) {
    this.root = root;
    this.dir = join(root, '.warden');
    this.statePath = join(this.dir, 'state.json');
    this.localPath = join(this.dir, 'local.json');
    this.logPath = join(this.dir, 'log.jsonl');
    this.lockPath = join(this.dir, 'lock');
    this.waiverJournal = join(this.dir, WAIVER_JOURNAL);
    this.waiverPaths = [this.statePath, this.localPath, this.logPath, join(root, 'warden.md')];
  }

  exists() {
    return existsSync(this.dir);
  }

  // A linked .warden (or state file) would send writes outside the checkout and read state from there.
  assertNoLinks() {
    for (const p of [this.dir, this.statePath, this.localPath, this.logPath, this.waiverJournal]) {
      let st;
      try {
        st = lstatSync(p);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) throw new StateError(`${relative(this.root, p)} is a symbolic link. Warden keeps its files inside the repository; replace the link with the real folder or file.`);
    }
  }

  // Throws StateError when state.json does not parse or is from a newer layout.
  readState({ forWrite = false } = {}) {
    this.assertNoLinks();
    if (!existsSync(this.statePath)) return emptyState();
    let s;
    try {
      s = JSON.parse(readFileSync(this.statePath, 'utf8'));
    } catch {
      throw new StateError(
        `.warden/state.json does not parse. The last good sequence number in .warden/log.jsonl is ${this.lastLoggedSeq()}. ` +
          'Restore the file from git history (git checkout -- .warden/state.json) or repair it by hand; Warden never repairs it silently.',
      );
    }
    if (forWrite && s.schema_version > SCHEMA_VERSION)
      throw new StateError(`.warden/state.json has schema_version ${s.schema_version}, newer than this package knows (${SCHEMA_VERSION}). Update the Warden package.`);
    return s;
  }

  // Keep malformed bytes until a transaction can save them before replacing local.json.
  readLocal() {
    let bytes;
    try {
      bytes = readFileSync(this.localPath);
    } catch {
      return emptyLocal();
    }
    try {
      const l = JSON.parse(bytes.toString('utf8'));
      const local = { ...emptyLocal(), ...l, session: { count: 0, ...l.session } };
      delete local.corrupt;
      return local;
    } catch {
      const local = emptyLocal();
      Object.defineProperty(local, 'corrupt', { value: bytes });
      return local;
    }
  }

  lastLoggedSeq() {
    try {
      const lines = readFileSync(this.logPath, 'utf8').trim().split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          return JSON.parse(lines[i]).seq;
        } catch {}
      }
    } catch {}
    return 0;
  }

  // A rename can install a new owner only at a missing or empty lock directory.
  // The owner's token is the name of its marker, so removing an old marker cannot remove a newer one.
  lock({ waitMs = 20_000 } = {}) {
    this.assertNoLinks();
    mkdirSync(this.dir, { recursive: true });
    const token = `${process.pid}.${randomBytes(6).toString('hex')}`;
    const candidate = `${this.lockPath}.${token}.tmp`;
    const deadline = Date.now() + waitMs;
    mkdirSync(candidate);
    try {
      writeFileSync(join(candidate, token), '');
      for (;;) {
        try {
          renameSync(candidate, this.lockPath);
          this.token = token;
          return;
        } catch (e) {
          if (!['EEXIST', 'ENOTEMPTY', 'ENOTDIR', 'EISDIR'].includes(e.code)) throw e;
          this.breakStale();
          if (Date.now() >= deadline) throw new LockBusyError('.warden/lock is held by another Warden process. Retry the call.');
          sleep(Math.min(deadline - Date.now(), 5 + Math.floor(Math.random() * 10)));
        }
      }
    } finally {
      if (this.token !== token) rmSync(candidate, { recursive: true, force: true });
    }
  }

  breakStale() {
    try {
      const stat = lstatSync(this.lockPath);
      if (stat.isFile()) {
        // Previous versions used a regular file. unlink cannot remove a new-style lock directory.
        if (abandoned(readFileSync(this.lockPath, 'utf8'), stat)) unlinkSync(this.lockPath);
      } else if (stat.isDirectory()) {
        const [token] = readdirSync(this.lockPath);
        if (!token || !LOCK_TOKEN.test(token)) return;
        const marker = join(this.lockPath, token);
        if (abandoned(token, lstatSync(marker))) unlinkSync(marker);
      }
    } catch {}
  }

  unlock() {
    if (!this.token) return;
    try {
      unlinkSync(join(this.lockPath, this.token));
      // Another writer may already have installed a nonempty directory.
      rmdirSync(this.lockPath);
    } catch {}
    this.token = null;
  }

  writeAtomic(path, data, options) {
    const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      writeFileSync(tmp, data, options);
      renameSync(tmp, path);
    } catch (e) {
      try { unlinkSync(tmp); } catch {}
      throw e;
    }
  }

  // The journal holds the original bytes. Its removal commits the waiver. Until then, each
  // original can be restored repeatedly, even if an earlier recovery stopped partway through.
  recoverWaiver() {
    const journal = readOptional(this.waiverJournal);
    if (!journal) return;
    const before = JSON.parse(journal);
    if (!Array.isArray(before) || before.length !== this.waiverPaths.length ||
        before.some((data) => data !== false && data !== null && typeof data !== 'string'))
      throw new StateError('The pending waiver journal is invalid. Restore it before using Warden.');
    for (const [i, path] of this.waiverPaths.entries()) {
      if (before[i] === false) continue;
      const current = readOptional(path);
      if (before[i] === null) {
        if (current) unlinkSync(path);
      } else {
        const original = Buffer.from(before[i], 'base64');
        if (!current?.equals(original)) this.writeAtomic(path, original, { flush: true, mode: lstatSync(path, { throwIfNoEntry: false })?.mode });
      }
    }
    syncDirectory(this.dir);
    if (before[3] !== false) syncDirectory(this.root);
    unlinkSync(this.waiverJournal);
    syncDirectory(this.dir);
  }

  commitWaiver(changes) {
    const before = this.waiverPaths.map((path, i) =>
      changes[i] === undefined ? false : readOptional(path)?.toString('base64') ?? null);
    this.writeAtomic(this.waiverJournal, JSON.stringify(before), { mode: 0o600, flush: true });
    try {
      syncDirectory(this.dir);
      for (const [i, path] of this.waiverPaths.entries()) {
        if (changes[i] !== undefined) {
          const mode = lstatSync(path, { throwIfNoEntry: false })?.mode;
          this.writeAtomic(path, changes[i], { flush: true, mode });
        }
      }
      syncDirectory(this.dir);
      if (changes[3] !== undefined) syncDirectory(this.root);
      unlinkSync(this.waiverJournal);
    } catch (e) {
      this.recoverWaiver();
      throw e;
    }
    syncDirectory(this.dir);
  }

  withLock(fn, lockOpts) {
    this.lock(lockOpts);
    try {
      this.recoverWaiver();
      return fn();
    } finally {
      this.unlock();
    }
  }

  // State, local and log are written only for what was touched.
  transact(fn, lockOpts) {
    return this.withLock(() => {
      const tx = { logs: [], stateDirty: false, localDirty: false };
      let stateObj, localObj;
      Object.defineProperty(tx, 'state', {
        get: () => (stateObj ??= this.readState({ forWrite: true })),
      });
      Object.defineProperty(tx, 'local', {
        get: () => (localObj ??= this.readLocal()),
      });
      tx.bump = () => {
        tx.stateDirty = true;
        return ++tx.state.seq;
      };
      tx.touchLocal = () => (tx.localDirty = true);
      tx.log = (event) => tx.logs.push({ seq: stateObj?.seq ?? this.readState().seq, at: new Date().toISOString(), ...event });
      const out = fn(tx);
      const stateData = tx.stateDirty ? JSON.stringify(stateObj, null, 2) + '\n' : undefined;
      const localData = tx.localDirty ? JSON.stringify(localObj, null, 2) + '\n' : undefined;
      const logData = tx.logs.length ? tx.logs.map((l) => JSON.stringify(l)).join('\n') + '\n' : undefined;
      if (tx.localDirty && localObj.corrupt) {
        const backup = `${this.localPath}.corrupt-${Date.now()}-${randomBytes(4).toString('hex')}`;
        this.writeAtomic(backup, localObj.corrupt, { mode: 0o600, flush: true });
        syncDirectory(this.dir);
      }
      if (tx.waiver) {
        const log = Buffer.concat([readOptional(this.logPath) ?? Buffer.alloc(0), Buffer.from(logData)]);
        this.commitWaiver([stateData, localData, log, tx.waiver.constitution]);
      } else {
        if (stateData !== undefined) this.writeAtomic(this.statePath, stateData);
        if (localData !== undefined) this.writeAtomic(this.localPath, localData);
        if (logData !== undefined) appendFileSync(this.logPath, logData);
      }
      return out;
    }, lockOpts);
  }
}
