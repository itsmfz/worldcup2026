#!/usr/bin/env node
// Import EA Sports FC (Ultimate Team) ratings onto player cards.
//   npm run import:fc
//
// Reads server/data/fc-ratings.csv and matches players to the loaded squads by
// name, disambiguated by nationality (so common names like "Marquinhos" match
// the right player). Goalkeepers get their GK attributes (DIV/HAN/KIC/REF/POS).
//
// Handles two CSV shapes: summary columns (OVR/PAC/SHO/...) used directly, or
// only detailed attributes (the six stats are then computed).
//
// DISPLAY ONLY — ea_fc ratings are shown on cards, NOT used in the engine.

const path = require('path');
const fs = require('fs');
const { listTeams, saveTeam } = require('../utils/storage');

const CSV_PATH = path.join(__dirname, '..', 'data', 'fc-ratings.csv');

function parseCSV(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

function norm(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
}
function num(v) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.round(n) : null;
}
function findCol(idx, aliases) {
  for (const a of aliases) if (idx[a] != null) return idx[a];
  return null;
}

// Nation aliases — EA's nation names vs our team names.
const NATION_ALIASES = {
  southkorea: ['korearepublic', 'korea'],
  unitedstates: ['usa', 'unitedstatesofamerica'],
  ivorycoast: ['cotedivoire'],
  czechia: ['czechrepublic'],
  turkey: ['turkiye'],
  iran: ['iriran'],
};
function nationKeys(name) {
  const n = norm(name);
  return [n, ...(NATION_ALIASES[n] || [])];
}

function computeSummary(get) {
  const w = (...p) => Math.round(p.reduce((s, [k, wt]) => s + (get(k) || 0) * wt, 0));
  return {
    pace: w(['acceleration', 0.45], ['sprintspeed', 0.55]),
    shooting: w(['finishing', 0.45], ['shotpower', 0.2], ['longshots', 0.2], ['positioning', 0.05], ['penalties', 0.05], ['volleys', 0.05]),
    passing: w(['shortpassing', 0.35], ['vision', 0.2], ['crossing', 0.2], ['longpassing', 0.15], ['curve', 0.05], ['freekickaccuracy', 0.05]),
    dribbling: w(['dribbling', 0.4], ['ballcontrol', 0.35], ['agility', 0.1], ['reactions', 0.05], ['balance', 0.05], ['composure', 0.05]),
    defending: w(['defawareness', 0.3], ['interceptions', 0.3], ['standingtackle', 0.2], ['headingaccuracy', 0.1], ['slidingtackle', 0.1]),
    physical: w(['strength', 0.5], ['stamina', 0.25], ['aggression', 0.2], ['jumping', 0.05]),
  };
}

(() => {
  if (!fs.existsSync(CSV_PATH)) {
    console.error('[import:fc] server/data/fc-ratings.csv not found — drop an EA FC CSV there.');
    process.exit(1);
  }

  const rows = parseCSV(fs.readFileSync(CSV_PATH, 'utf8'));
  const idx = {};
  rows[0].forEach((h, i) => { idx[h.trim().toLowerCase().replace(/[\s_]/g, '')] = i; });

  const cOverall = findCol(idx, ['overallrating', 'overall', 'ovr']);
  const cName = findCol(idx, ['longname', 'fullname', 'name', 'shortname']);
  const cNation = findCol(idx, ['nation', 'nationality', 'nationname', 'country']);
  const cPos = findCol(idx, ['position', 'positions', 'playerpositions', 'bestposition']);
  if (cOverall == null || cName == null) {
    console.error('[import:fc] CSV needs a name column and an overall-rating column.');
    process.exit(1);
  }
  const summaryCols = {
    pace: findCol(idx, ['pace', 'pac']), shooting: findCol(idx, ['shooting', 'sho']),
    passing: findCol(idx, ['passing', 'pas']), dribbling: findCol(idx, ['dribbling', 'dri']),
    defending: findCol(idx, ['defending', 'def']), physical: findCol(idx, ['physical', 'physic', 'phy']),
  };
  const haveSummary = Object.values(summaryCols).every(v => v != null);
  const gkCols = {
    diving: findCol(idx, ['gkdiving', 'gkdiv']), handling: findCol(idx, ['gkhandling', 'gkhan']),
    kicking: findCol(idx, ['gkkicking', 'gkkic']), reflexes: findCol(idx, ['gkreflexes', 'gkref']),
    positioning: findCol(idx, ['gkpositioning', 'gkpos']),
  };
  const haveGk = Object.values(gkCols).every(v => v != null);

  // Index CSV rows by name (+ name|nation) — keep highest-overall per key.
  const csvByName = new Map();
  const csvByNameNation = new Map();
  for (const row of rows.slice(1)) {
    const nm = norm(row[cName]);
    if (!nm) continue;
    const ovr = num(row[cOverall]) || 0;
    const prev = csvByName.get(nm);
    if (!prev || ovr > (num(prev[cOverall]) || 0)) csvByName.set(nm, row);
    if (cNation != null) {
      const key = nm + '|' + norm(row[cNation]);
      const p2 = csvByNameNation.get(key);
      if (!p2 || ovr > (num(p2[cOverall]) || 0)) csvByNameNation.set(key, row);
    }
  }

  function rowFor(player, country) {
    const nm = norm(player.name);
    for (const nk of nationKeys(country)) {
      const r = csvByNameNation.get(nm + '|' + nk);
      if (r) return r;
    }
    return csvByName.get(nm) || null; // fallback: name only (highest OVR)
  }

  const dirty = new Set();
  let matched = 0;
  for (const team of listTeams()) {
    for (const player of team.squad || []) {
      const row = rowFor(player, team.name);
      if (!row) continue;

      const isGk = /gk|goalkeeper/i.test(player.position || '') ||
        (cPos != null && /\bgk\b/i.test(row[cPos] || ''));

      const ea = { overall: num(row[cOverall]), is_gk: isGk, version: 'EA FC 25', imported_at: new Date().toISOString() };
      if (isGk && haveGk) {
        for (const [k, ci] of Object.entries(gkCols)) ea[k] = num(row[ci]);
      } else {
        const stats = haveSummary
          ? Object.fromEntries(Object.entries(summaryCols).map(([k, ci]) => [k, num(row[ci])]))
          : computeSummary(key => Number(row[idx[key]]) || 0);
        Object.assign(ea, stats);
      }
      player.ea_fc = ea;
      dirty.add(team);
      matched++;
    }
  }

  for (const t of dirty) saveTeam(t);
  const totalSquad = listTeams().reduce((s, t) => s + (t.squad || []).length, 0);
  console.log(`[import:fc] ${rows.length - 1} CSV players read · ${matched} matched (nationality-checked).`);
  console.log(`[import:fc] ${totalSquad - matched} squad players not in this dataset.`);
})();
