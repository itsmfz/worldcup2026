const express = require('express');
const { listVenues, getVenue } = require('../utils/storage');

const router = express.Router();

router.get('/', (_req, res) => res.json(listVenues()));
router.get('/:id', (req, res) => {
  const v = getVenue(req.params.id);
  if (!v) return res.status(404).json({ error: 'venue not found' });
  res.json(v);
});

module.exports = router;
