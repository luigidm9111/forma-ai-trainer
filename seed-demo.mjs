// Deterministic seeded demo dataset generator (single personal fictional profile, zero real/personal data).
// Usage:
//   import { seedDemo } from './seed-demo.mjs';
//   or standalone: node seed-demo.mjs [--reset]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openDb } from './db.mjs';

const ROOT = import.meta.dirname;
const DEMO_SEED = 20261114;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hashPw = p => {
  const s = crypto.randomBytes(16);
  return s.toString('hex') + ':' + crypto.scryptSync(p, s, 32).toString('hex');
};

const romeDay = (t = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(t);

const dayAdd = (d, n) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

const isoWeek = day => {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3);
  const y = d.getUTCFullYear();
  const j = new Date(Date.UTC(y, 0, 4));
  return y + '-W' + String(1 + Math.round(((d - j) / 864e5 - 3 + ((j.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0');
};

export function seedDemo(db, { encS = s => s, demoPasswords = false } = {}) {
  const rng = mulberry32(DEMO_SEED);
  const rk = () => Math.floor(rng() * 0xffffffff).toString(16).padStart(8, '0');

  const one = (q, ...a) => db.prepare(q).get(...a);
  const all = (q, ...a) => db.prepare(q).all(...a);
  const run = (q, ...a) => db.prepare(q).run(...a);

  if (one("SELECT 1 x FROM meta WHERE k='demo-seed-v1'")) return null;

  const catalogSeed = JSON.parse(fs.readFileSync(path.join(ROOT, 'seed-exercises.json'), 'utf8'));
  const genericSeed = JSON.parse(fs.readFileSync(path.join(ROOT, 'seed-generics.json'), 'utf8'));

  const now = Date.now();
  const today = romeDay(now);
  const secrets = [];

  const tx = fn => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const v = fn();
      db.exec('COMMIT');
      return v;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  tx(() => {
    if (!one('SELECT id FROM exercises')) {
      for (const e of catalogSeed) {
        const imgs = JSON.stringify(['/img/' + e.img0, '/img/' + e.img1]);
        run(
          'INSERT INTO exercises(name,muscle,equip,level,instr,img0,img1,imgs,src) VALUES(?,?,?,?,?,?,?,?,?)',
          e.name, e.muscle, e.equip, e.level, e.instr, '/img/' + e.img0, '/img/' + e.img1, imgs, e.src
        );
      }
    }

    const exId = key => {
      const n = catalogSeed.find(e => e.key === key)?.name;
      return n ? one('SELECT id,name FROM exercises WHERE name=?', n) : null;
    };

    const mkDay = (t, keys, d = '3 × 10', r = '60s') => ({
      t,
      ex: keys.split(' ').map(k => {
        const found = exId(k);
        return { k: rk(), eid: found?.id || null, n: found?.name || k, d, r, note: '' };
      })
    });

    if (!one('SELECT id FROM plans')) {
      const plans = [
        [
          'Forza equilibrata · 3 giorni',
          'Scheda personale dimostrativa a 3 sedute: progressione lineare sui fondamentali con recuperi completi.',
          'Forza',
          55,
          [
            mkDay('Giorno A · Gambe & Core', 'Barbell_Squat Romanian_Deadlift Leg_Press Standing_Calf_Raises Plank', '4 × 8', '90s'),
            mkDay('Giorno B · Spinta', 'Barbell_Bench_Press_-_Medium_Grip Incline_Dumbbell_Press Dumbbell_Shoulder_Press Triceps_Pushdown', '3 × 10', '75s'),
            mkDay('Giorno C · Trazione', 'Wide-Grip_Lat_Pulldown Seated_Cable_Rows One-Arm_Dumbbell_Row Face_Pull Dumbbell_Bicep_Curl', '3 × 10', '75s')
          ]
        ],
        [
          'Tonificazione e mobilità · Full body',
          'Programma demo orientato a controllo motorio, postura e continuità settimanale.',
          'Benessere',
          40,
          [
            mkDay('Full Body A', 'Goblet_Squat Incline_Push-Up Butt_Lift_Bridge Seated_Cable_Rows Dead_Bug', '3 × 12', '60s'),
            mkDay('Full Body B', 'Bodyweight_Walking_Lunge Dumbbell_Shoulder_Press Band_Pull_Apart Cat_Stretch Childs_Pose', '3 × 12', '60s')
          ]
        ]
      ];
      for (const [t, b, tag, m, ex] of plans) {
        run('INSERT INTO plans(title,body,tag,minutes,ex) VALUES(?,?,?,?,?)', t, b, tag, m, JSON.stringify(ex));
      }
      for (const w of genericSeed) {
        const ex = w.days.map(g => ({
          t: g.title,
          ex: g.keys.map(k => {
            const found = exId(k);
            return { k: rk(), eid: found?.id || null, n: found?.name || k, d: g.d || '3 × 10', r: '60–90s', note: '' };
          })
        }));
        run('INSERT INTO plans(title,body,tag,minutes,ex) VALUES(?,?,?,?,?)', w.title, w.body, w.tag, w.minutes, JSON.stringify(ex));
      }
    }

    const planRows = all('SELECT * FROM plans ORDER BY id');

    // Single personal demo profile (deterministic seed)
    const p = {
      username: 'elena.rossi',
      first: 'Elena',
      last: 'Rossi',
      bd: '1992-04-18',
      gender: 'Donna',
      quest: {
        phone: '+39 000 0000001',
        email: 'elena.rossi@example.invalid',
        job: 'Sedentario (scrivania, ore al pc)',
        goal: 'Forza',
        freq: '3',
        dur: '60 minuti',
        last: 'Mi sto allenando regolarmente',
        a1: 'NO', n1: '', a2: 'NO', n2: '', a3: 'NO', n3: '', a4: 'NO', n4: '', a5: 'NO', n5: ''
      },
      daysOffset: [0, -1, -2, -3, -5, -7, -9, -11, -13, -15, -18, -20, -23, -26],
      bwBase: 64.8,
      bwDelta: -0.17
    };

    let uid = one('SELECT id FROM users WHERE name=?', p.username)?.id;
    if (!uid) {
      const pw = demoPasswords ? 'DemoAtleta2026!' : crypto.randomBytes(12).toString('base64url');
      uid = Number(run(
        "INSERT INTO users(name,first_name,last_name,birth_date,hash,role,must_change,gender,demo,last_seen,last_ip,quest,quest_at,consent_v,consent_at) VALUES(?,?,?,?,?,'user',0,?,1,?,?,?,?,2,?)",
        p.username, p.first, p.last, p.bd, hashPw(pw), p.gender, now - 3600000, '198.51.100.10',
        encS(JSON.stringify(p.quest)), now - 14 * 864e5, now - 14 * 864e5
      ).lastInsertRowid);
      secrets.push({ name: p.username, role: 'user', password: pw });

      // Primary active workout + secondary archived/available plan
      const src = planRows[0];
      const wid = Number(run(
        'INSERT INTO workouts(uid,title,body,tag,minutes,ex,ts,arch) VALUES(?,?,?,?,?,?,?,0)',
        uid, src.title, src.body, src.tag, src.minutes, src.ex, now - 21 * 864e5
      ).lastInsertRowid);
      if (planRows[1]) {
        const src2 = planRows[1];
        run(
          'INSERT INTO workouts(uid,title,body,tag,minutes,ex,ts,arch) VALUES(?,?,?,?,?,?,?,1)',
          uid, src2.title, src2.body, src2.tag, src2.minutes, src2.ex, now - 45 * 864e5
        );
      }

      const daysArr = JSON.parse(src.ex);
      if (daysArr[0]?.ex?.length >= 2) {
        run('INSERT OR IGNORE INTO progress VALUES(?,0,0)', wid);
        run('INSERT OR IGNORE INTO progress VALUES(?,0,1)', wid);
      }

      // Seed wlog & active days
      for (let i = 0; i < p.daysOffset.length; i++) {
        const dStr = dayAdd(today, p.daysOffset[i]);
        const di = i % daysArr.length;
        run('INSERT OR IGNORE INTO wlog(uid,day,wid,di,title) VALUES(?,?,?,?,?)', uid, dStr, wid, di, src.title);
        run('INSERT OR IGNORE INTO act(day,uid) VALUES(?,?)', dStr, uid);
      }

      // Seed body weight history (10 points over ~50 days)
      for (let i = 9; i >= 0; i--) {
        const ts = now - (i * 5 + 1) * 864e5;
        const val = Math.round((p.bwBase + (9 - i) * p.bwDelta + (rng() - 0.5) * 0.3) * 10) / 10;
        run("INSERT INTO weights(uid,ek,kg,reps,ts) VALUES(?,'body',?,NULL,?)", uid, val, ts);
      }

      // Seed exercise load progression for first 4 exercises
      const flatEx = daysArr.flatMap(g => g.ex).slice(0, 4);
      for (let ei = 0; ei < flatEx.length; ei++) {
        const exItem = flatEx[ei];
        const baseKg = 20 + ei * 10 + Math.floor(rng() * 10);
        for (let step = 0; step < 4; step++) {
          const ts = now - (21 - step * 6) * 864e5;
          const kg = Math.round((baseKg + step * 2.5) * 2) / 2;
          run('INSERT INTO weights(uid,ek,kg,reps,ts) VALUES(?,?,?,?,?)', uid, 'w:' + wid + ':' + exItem.k, kg, 8 + (step % 3), ts);
        }
      }

      // Seed body measurements
      const baseMeas = { vita: 69.5, fianchi: 96.0, petto: 89.0, braccio: 28.5, coscia: 54.0 };
      for (const [mk, mv] of Object.entries(baseMeas)) {
        run('INSERT INTO weights(uid,ek,kg,reps,ts) VALUES(?,?,?,NULL,?)', uid, 'm:' + mk, mv + 1.2, now - 28 * 864e5);
        run('INSERT INTO weights(uid,ek,kg,reps,ts) VALUES(?,?,?,NULL,?)', uid, 'm:' + mk, mv, now - 2 * 864e5);
      }

      // Seed BIA values
      const bia = { fat: 21.4, fatkg: 13.5, lean: 49.6, muscle: 27.8, water: 36.2, bmr: 1420, phase: 6.4, visc: 4 };
      for (const [bk, bv] of Object.entries(bia)) {
        run('INSERT INTO weights(uid,ek,kg,reps,ts) VALUES(?,?,?,NULL,?)', uid, 'b:' + bk, bv, now - 5 * 864e5);
      }

      // Seed weekly check-ins
      const notes = [
        'Ottimo recupero questa settimana, energia alta su tutti gli esercizi.',
        'Seduta gambe impegnativa ma tecnica pulita.',
        'Sonno regolare e buona progressione sui carichi.'
      ];
      for (let w = 0; w < 3; w++) {
        const wk = isoWeek(dayAdd(today, -(w + 1) * 7));
        run(
          'INSERT OR IGNORE INTO checkins(uid,week,ts,mood,sleep,energy,note) VALUES(?,?,?,?,?,?,?)',
          uid, wk, now - (w + 1) * 7 * 864e5, 4 + (w % 2), 4, 4 + ((w + 1) % 2), encS(notes[w % notes.length])
        );
      }

      // Seed personal calendar session
      run(
        "INSERT INTO appts(uid,day,tm,dur,st,note,ts,exp) VALUES(?,?, '10:00', 60, 'ok', 'Seduta A · Gambe e Core · focus tecnica squat', ?, 0)",
        uid, dayAdd(today, 2), now
      );
    }

    // Personal features enabled for demo
    const demoFeats = {
      streak: 1, chart: 1, badges: 1, photos: 1, checkin: 1, body: 1,
      meas: 1, bia: 1, bia_data: 1, cal: 1, tips: 1,
      push: 0, pn_remind: 0, pn_notice: 0
    };
    run("INSERT OR REPLACE INTO meta(k,v) VALUES('feat',?)", JSON.stringify(demoFeats));
    run("INSERT OR REPLACE INTO meta(k,v) VALUES('timer','1')");
    run("INSERT OR REPLACE INTO meta(k,v) VALUES('cal',?)", JSON.stringify({
      open: 1, start: '09:00', end: '19:00', ls: '13:00', le: '14:00',
      days: 5, slot: 60, exp: 24, ahead: 21, of: '', ot: '', om: ''
    }));
    run("INSERT OR REPLACE INTO meta(k,v) VALUES('nav',?)", JSON.stringify({
      order: ['home', 'cal', 'bia', 'me', 'guide'],
      hide: { admin: [], user: [] }
    }));

    // Personal weekly goal notice
    run(
      'INSERT INTO notices(text,until,created) VALUES(?,?,?)',
      'Obiettivo settimana: 3 sedute complete. Apri l’AI Trainer per adattare i carichi in base al tuo recupero.',
      now + 14 * 864e5, now
    );

    run("INSERT INTO meta(k,v) VALUES('demo-seed-v1','1')");
  });

  return secrets;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const DB = process.env.DB || path.join(ROOT, 'data', 'forma.db');
  if (process.argv.includes('--reset') && fs.existsSync(DB)) {
    for (const ext of ['', '-wal', '-shm']) fs.rmSync(DB + ext, { force: true });
  }
  const db = openDb(DB);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL COLLATE NOCASE,hash TEXT NOT NULL,role TEXT NOT NULL,must_change INTEGER NOT NULL DEFAULT 0,age INTEGER,gender TEXT NOT NULL DEFAULT '',demo INTEGER NOT NULL DEFAULT 0,first_name TEXT NOT NULL DEFAULT '',last_name TEXT NOT NULL DEFAULT '',birth_date TEXT,last_seen INTEGER,last_ip TEXT,blocked INTEGER NOT NULL DEFAULT 0,quest TEXT,quest_at INTEGER,consent_v INTEGER,consent_at INTEGER);
    CREATE TABLE IF NOT EXISTS workouts(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',tag TEXT NOT NULL DEFAULT '',minutes INTEGER NOT NULL DEFAULT 30,ex TEXT NOT NULL DEFAULT '[]',ts INTEGER NOT NULL,arch INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS exercises(id INTEGER PRIMARY KEY,name TEXT NOT NULL,muscle TEXT NOT NULL,equip TEXT NOT NULL,level TEXT NOT NULL,instr TEXT NOT NULL,img0 TEXT NOT NULL DEFAULT '',img1 TEXT NOT NULL DEFAULT '',src TEXT NOT NULL DEFAULT '',vid TEXT NOT NULL DEFAULT '',imgs TEXT NOT NULL DEFAULT '',params TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS plans(id INTEGER PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',tag TEXT NOT NULL DEFAULT '',minutes INTEGER NOT NULL,ex TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v TEXT);
    CREATE TABLE IF NOT EXISTS weights(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,ek TEXT NOT NULL,kg REAL NOT NULL,reps INTEGER,ts INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS progress(wid INTEGER REFERENCES workouts(id) ON DELETE CASCADE,di INTEGER,ei INTEGER,PRIMARY KEY(wid,di,ei));
    CREATE TABLE IF NOT EXISTS hits(hr INTEGER NOT NULL,who TEXT NOT NULL,n INTEGER NOT NULL DEFAULT 0,e INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(hr,who));
    CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY,ts INTEGER NOT NULL,ip TEXT NOT NULL,pg TEXT NOT NULL,bot INTEGER NOT NULL,ua TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS act(day TEXT NOT NULL,uid INTEGER NOT NULL,PRIMARY KEY(day,uid));
    CREATE TABLE IF NOT EXISTS usage(day TEXT NOT NULL,k TEXT NOT NULL,uid INTEGER NOT NULL,n INTEGER NOT NULL DEFAULT 1,PRIMARY KEY(day,k,uid));
    CREATE TABLE IF NOT EXISTS appts(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,day TEXT NOT NULL,tm TEXT NOT NULL,dur INTEGER NOT NULL,st TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',ts INTEGER NOT NULL,exp INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS notifs(id INTEGER PRIMARY KEY,ts INTEGER NOT NULL,kind TEXT NOT NULL,uid INTEGER,txt TEXT NOT NULL,seen INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS wlog(uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,day TEXT NOT NULL,wid INTEGER NOT NULL,di INTEGER NOT NULL DEFAULT 0,title TEXT NOT NULL DEFAULT '',PRIMARY KEY(uid,day,wid,di));
    CREATE TABLE IF NOT EXISTS checkins(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,week TEXT NOT NULL,ts INTEGER NOT NULL,mood INTEGER NOT NULL,sleep INTEGER NOT NULL,energy INTEGER NOT NULL,note TEXT NOT NULL DEFAULT '',UNIQUE(uid,week));
    CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY,text TEXT NOT NULL,until INTEGER NOT NULL,created INTEGER NOT NULL);
  `);
  const dkf = path.join(path.dirname(DB), 'forma-data.key');
  if (!fs.existsSync(dkf)) fs.writeFileSync(dkf, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  const dk = Buffer.from(fs.readFileSync(dkf, 'utf8').trim(), 'hex');
  const encB = b => {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', dk, iv);
    const ct = Buffer.concat([c.update(b), c.final()]);
    return Buffer.concat([Buffer.from('FM1'), iv, c.getAuthTag(), ct]);
  };
  const encS = s => s ? 'enc:' + encB(Buffer.from(String(s))).toString('base64') : s;
  const res = seedDemo(db, { encS, demoPasswords: true });
  console.log(res ? '[forma] Demo seeded: elena.rossi' : '[forma] Demo already seeded');
  db.close();
}
