const express = require('express');
const { query } = require('../database/db');

const thirdPartyRoutes = express.Router();
thirdPartyRoutes.use(express.json());

// Create a new third-party URL
thirdPartyRoutes.post('/', async (req, res) => {
  try {
    const { name, url } = req.body;

    if (!name || !url) {
      return res.status(400).json({ error: 'Name and URL are required' });
    }

    const checkResult = await query(
      'SELECT * FROM third_party_urls WHERE name = $1',
      [name]
    );

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    const result = await query(
      'INSERT INTO third_party_urls (name, url) VALUES ($1, $2) RETURNING *',
      [name, url],
      { isWrite: true }
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all third-party URLs
thirdPartyRoutes.get('/', async (req, res) => {
  try {
    const result = await query(
      'SELECT * FROM third_party_urls ORDER BY created_at DESC'
    );
    return res.status(200).json(result.rows);
  } catch (error) {
    console.error('Error querying third-party URLs:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Get a specific third-party URL by ID
thirdPartyRoutes.get('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await query(
      'SELECT * FROM third_party_urls WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error querying third-party URL by ID:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Update an existing third-party URL by ID
thirdPartyRoutes.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { name, url } = req.body;

  if (!name || !url) {
    return res.status(400).json({ error: 'Name and URL are required' });
  }

  try {
    const checkResult = await query(
      'SELECT * FROM third_party_urls WHERE name = $1 AND id != $2',
      [name, id]
    );

    if (checkResult.rows.length > 0) {
      return res.status(400).json({ error: 'Name must be unique' });
    }

    const result = await query(
      'UPDATE third_party_urls SET name = $1, url = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *',
      [name, url, id],
      { isWrite: true }
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json(result.rows[0]);
  } catch (error) {
    console.error('Error updating third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete a specific third-party URL by ID
thirdPartyRoutes.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await query(
      'DELETE FROM third_party_urls WHERE id = $1 RETURNING *',
      [id],
      { isWrite: true }
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'URL not found' });
    }

    return res.status(200).json({ message: 'URL deleted successfully' });
  } catch (error) {
    console.error('Error deleting third-party URL:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = thirdPartyRoutes;
