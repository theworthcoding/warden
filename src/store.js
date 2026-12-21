// Files in the developer's repository (specs/mcp-server.md sections 2 and 3).
// Every write takes the lock, re-reads, applies, and writes through a temporary file and rename.
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, openSync, closeSync, statSync, unlinkSync, appendFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { catalog } from './catalog.js';

export const SCHEMA_VERSION = 1;
const LOCK_STALE_MS = 30_000;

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

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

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
  }

  exists() {
    return existsSync(this.dir);
  }

  // Throws StateError when state.json does not parse or is from a newer layout.
  readState({ forWrite = false } = {}) {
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

  readLocal() {
    try {
      const l = JSON.parse(readFileSync(this.localPath, 'utf8'));
      return { ...emptyLocal(), ...l, session: { count: 0, ...l.session } };
    } catch {
      return emptyLocal();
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

  lock() {
    mkdirSync(this.dir, { recursive: true });
    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        closeSync(openSync(this.lockPath, 'wx'));
        return;
      } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try {
          if (Date.now() - statSync(this.lockPath).mtimeMs > LOCK_STALE_MS) unlinkSync(this.lockPath); // abandoned
        } catch {}
        if (Date.now() > deadline) throw new StateError('.warden/lock is held by another Warden process for over 20 seconds. Retry the call.');
        sleep(5 + Math.floor(Math.random() * 10));
      }
    }
  }

  unlock() {
    try {
      unlinkSync(this.lockPath);
    } catch {}
  }

  writeAtomic(path, data) {
    const tmp = `${path}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, path);
  }

  // fn(tx) under the lock. tx.state / tx.local are fresh reads; tx.bump() takes the next seq;
  // tx.log(event) queues a log line. State, local and log are written only for what was touched.
  transact(fn) {
    this.lock();
    try {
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
      if (tx.stateDirty) this.writeAtomic(this.statePath, JSON.stringify(stateObj, null, 2) + '\n');
      if (tx.localDirty) this.writeAtomic(this.localPath, JSON.stringify(localObj, null, 2) + '\n');
      if (tx.logs.length) appendFileSync(this.logPath, tx.logs.map((l) => JSON.stringify(l)).join('\n') + '\n');
      return out;
    } finally {
      this.unlock();
    }
  }
}
