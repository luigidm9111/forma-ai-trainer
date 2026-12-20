// Encrypted SQLite database helper (SQLCipher 4, 256-bit raw hex key stored outside the DB with 0600 permissions).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3-multiple-ciphers';

const defaultKeyFile = (dbFile) =>
  process.env.FORMA_DBKEY_FILE || path.join(path.dirname(dbFile), 'forma-db.key');

export const dbKey = (dbFile = path.join(import.meta.dirname, 'data', 'forma.db'), { create = true } = {}) => {
  if (process.env.FORMA_DB_KEY) {
    const k = process.env.FORMA_DB_KEY.trim();
    if (!/^[0-9a-f]{64}$/i.test(k)) throw Error('Invalid FORMA_DB_KEY (expected 64 hex chars)');
    return k.toLowerCase();
  }
  const kf = defaultKeyFile(dbFile);
  if (!fs.existsSync(kf)) {
    if (!create) throw Error('Missing DB key file: ' + kf);
    fs.mkdirSync(path.dirname(kf), { recursive: true, mode: 0o700 });
    const k = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(kf, k + '\n', { mode: 0o600 });
    return k;
  }
  const k = fs.readFileSync(kf, 'utf8').trim();
  if (!/^[0-9a-f]{64}$/i.test(k)) throw Error('Invalid DB key file: ' + kf);
  return k.toLowerCase();
};

export const openDb = (file, { readOnly = false, key } = {}) => {
  if (!readOnly) fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const resolvedKey = key !== undefined ? key : dbKey(file, { create: !readOnly });
  const d = new Database(file, { readonly: readOnly });
  if (resolvedKey) {
    d.pragma("cipher='sqlcipher'");
    d.pragma(`key="x'${resolvedKey}'"`);
  }
  return d;
};
