const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TEAMS_DIR = path.join(DATA_DIR, 'teams');
const VENUES_DIR = path.join(DATA_DIR, 'venues');
const SIM_DIR = path.join(DATA_DIR, 'simulations');
const HIST_DIR = path.join(DATA_DIR, 'historical');

function ensure(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}
[DATA_DIR, TEAMS_DIR, VENUES_DIR, SIM_DIR, HIST_DIR].forEach(ensure);

function readJSON(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function listTeams() {
  if (!fs.existsSync(TEAMS_DIR)) return [];
  return fs.readdirSync(TEAMS_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => readJSON(path.join(TEAMS_DIR, f)))
    .filter(Boolean);
}

function getTeam(code) {
  const file = path.join(TEAMS_DIR, `${code.toUpperCase()}.json`);
  return readJSON(file);
}

function saveTeam(team) {
  const code = (team.code || '').toUpperCase();
  if (!code) throw new Error('team.code required');
  writeJSON(path.join(TEAMS_DIR, `${code}.json`), team);
  return team;
}

function listVenues() {
  if (!fs.existsSync(VENUES_DIR)) return [];
  return fs.readdirSync(VENUES_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => readJSON(path.join(VENUES_DIR, f)))
    .filter(Boolean);
}

function getVenue(id) {
  return listVenues().find(v => v.id === id);
}

function saveSimulation(result) {
  const ts = Date.now();
  const id = `sim_${ts}`;
  const record = { id, timestamp: new Date(ts).toISOString(), ...result };
  writeJSON(path.join(SIM_DIR, `${id}.json`), record);
  return record;
}

function listSimulations() {
  if (!fs.existsSync(SIM_DIR)) return [];
  return fs.readdirSync(SIM_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => readJSON(path.join(SIM_DIR, f)))
    .filter(Boolean)
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
}

function readHistorical(year) {
  return readJSON(path.join(HIST_DIR, `${year}.json`), null);
}

function writeHistorical(year, data) {
  writeJSON(path.join(HIST_DIR, `${year}.json`), data);
}

module.exports = {
  DATA_DIR, TEAMS_DIR, VENUES_DIR, SIM_DIR, HIST_DIR,
  readJSON, writeJSON,
  listTeams, getTeam, saveTeam,
  listVenues, getVenue,
  saveSimulation, listSimulations,
  readHistorical, writeHistorical,
};
