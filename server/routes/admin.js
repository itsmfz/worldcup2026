const express = require('express');
const { spawn } = require('child_process');
const path = require('path');

const router = express.Router();
const SCRIPTS = path.join(__dirname, '..', 'scripts');

// Run one of our import scripts as a child process and return its stdout.
function runScript(filename) {
  return new Promise((resolve, reject) => {
    // pass --use-system-ca so the child Node honours the OS cert store
    // (mirrors how the parent server is launched).
    const child = spawn(process.execPath,
      ['--use-system-ca', path.join(SCRIPTS, filename)],
      { env: process.env });
    let out = '', err = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve(out);
      else reject(new Error((err || `exit ${code}`).trim().slice(0, 500)));
    });
  });
}

// Pull the latest squads from Wikipedia and re-import EA FC ratings — covers
// the fast part of the data refresh. Enrichment stays a separate background job.
router.post('/refresh-squads', async (_req, res, next) => {
  try {
    const t0 = Date.now();
    const wikiOut = await runScript('import-wikipedia.js');
    const fcOut = await runScript('import-fc-ratings.js');

    const wikiSummary = (wikiOut.match(/\d+ team\(s\) populated[^\n]*/) || [''])[0];
    const fcSummary = (fcOut.match(/\d+ matched[^\n]*/) || [''])[0];

    res.json({
      ok: true,
      durationMs: Date.now() - t0,
      wikipedia: { summary: wikiSummary.trim(), output: wikiOut },
      ea_fc: { summary: fcSummary.trim(), output: fcOut },
    });
  } catch (e) { next(e); }
});

module.exports = router;
