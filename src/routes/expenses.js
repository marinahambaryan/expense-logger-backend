const express = require('express');
const { query } = require('../db');
const {
  generateReceiptKey,
  getPresignedPutUrl,
  getPresignedGetUrl,
  isS3Configured,
} = require('../lib/s3');

const router = express.Router();

const CURRENCIES = ['AMD', 'USD', 'EUR'];
const PAYMENT_METHODS = ['Cash', 'Card'];

function validateCurrency(val) {
  return typeof val === 'string' && CURRENCIES.includes(val);
}

function validatePaymentMethod(val) {
  return typeof val === 'string' && PAYMENT_METHODS.includes(val);
}

function normalizePhotos(photos) {
  if (Array.isArray(photos)) return photos;
  if (typeof photos === 'string') return [photos];
  return [];
}

// POST /api/expenses/presign-photo – get presigned PUT URL for direct S3 upload (call before /:id)
router.post('/presign-photo', async (req, res) => {
  try {
    if (!isS3Configured()) {
      return res.status(503).json({ error: 'S3 upload is not configured' });
    }
    const contentType = (req.body.contentType || 'image/jpeg').trim();
    const key = generateReceiptKey(contentType);
    const { uploadUrl } = await getPresignedPutUrl(key, contentType);
    res.json({ uploadUrl, key });
  } catch (err) {
    console.error('POST /api/expenses/presign-photo:', err);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
});

// GET /api/expenses – list all (optional query: category, startDate, endDate)
router.get('/', async (req, res) => {
  try {
    const { category, startDate, endDate } = req.query;
    let sql = 'SELECT id, amount, currency, category, merchant, note, date, payment_method, photos FROM expenses WHERE 1=1';
    const params = [];
    let i = 1;

    if (category) {
      sql += ` AND category = $${i}`;
      params.push(category);
      i++;
    }
    if (startDate) {
      sql += ` AND date >= $${i}::timestamptz`;
      params.push(startDate);
      i++;
    }
    if (endDate) {
      sql += ` AND date <= $${i}::timestamptz`;
      params.push(endDate);
      i++;
    }

    sql += ' ORDER BY date DESC';

    const result = await query(sql, params);
    const rows = result.rows.map(rowToExpense);
    const expenses = await resolvePhotoUrls(rows);
    res.json(expenses);
  } catch (err) {
    console.error('GET /api/expenses:', err);
    res.status(500).json({ error: 'Failed to fetch expenses' });
  }
});

// GET /api/expenses/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await query(
      'SELECT id, amount, currency, category, merchant, note, date, payment_method, photos FROM expenses WHERE id = $1',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    const [expense] = await resolvePhotoUrls([rowToExpense(result.rows[0])]);
    res.json(expense);
  } catch (err) {
    console.error('GET /api/expenses/:id:', err);
    res.status(500).json({ error: 'Failed to fetch expense' });
  }
});

// POST /api/expenses – create (id optional; generated if missing)
router.post('/', async (req, res) => {
  try {
    const body = req.body;
    const amount = body.amount != null ? String(body.amount).trim() : '';
    const currency = body.currency;
    const category = body.category != null ? String(body.category).trim() || null : null;
    const merchant = body.merchant != null ? String(body.merchant).trim() : '';
    const note = body.note != null ? String(body.note).trim() : '';
    const dateRaw = body.date;
    const paymentMethod = body.paymentMethod;
    const photos = normalizePhotos(body.photos);

    if (!amount) {
      return res.status(400).json({ error: 'amount is required' });
    }
    if (!validateCurrency(currency)) {
      return res.status(400).json({ error: 'currency must be AMD, USD, or EUR' });
    }
    if (!validatePaymentMethod(paymentMethod)) {
      return res.status(400).json({ error: 'paymentMethod must be Cash or Card' });
    }

    const date = dateRaw ? new Date(dateRaw) : new Date();
    if (Number.isNaN(date.getTime())) {
      return res.status(400).json({ error: 'Invalid date' });
    }

    const id = body.id && String(body.id).trim() ? String(body.id).trim() : generateId();

    await query(
      `INSERT INTO expenses (id, amount, currency, category, merchant, note, date, payment_method, photos)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, amount, currency, category, merchant, note, date, paymentMethod, JSON.stringify(photos)]
    );

    const expense = {
      id,
      amount,
      currency,
      category,
      merchant,
      note,
      date: date.toISOString(),
      paymentMethod,
      photos,
    };
    const [resolved] = await resolvePhotoUrls([expense]);
    res.status(201).json(resolved);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Expense with this id already exists' });
    }
    console.error('POST /api/expenses:', err);
    res.status(500).json({ error: 'Failed to create expense' });
  }
});

// PUT /api/expenses/:id
router.put('/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const body = req.body;
    const amount = body.amount != null ? String(body.amount).trim() : undefined;
    const currency = body.currency;
    const category = body.category != null ? String(body.category).trim() || null : undefined;
    const merchant = body.merchant != null ? String(body.merchant).trim() : undefined;
    const note = body.note != null ? String(body.note).trim() : undefined;
    const dateRaw = body.date;
    const paymentMethod = body.paymentMethod;
    const photos = body.photos !== undefined ? normalizePhotos(body.photos) : undefined;

    if (currency !== undefined && !validateCurrency(currency)) {
      return res.status(400).json({ error: 'currency must be AMD, USD, or EUR' });
    }
    if (paymentMethod !== undefined && !validatePaymentMethod(paymentMethod)) {
      return res.status(400).json({ error: 'paymentMethod must be Cash or Card' });
    }

    let date = undefined;
    if (dateRaw !== undefined) {
      date = new Date(dateRaw);
      if (Number.isNaN(date.getTime())) {
        return res.status(400).json({ error: 'Invalid date' });
      }
    }

    const result = await query(
      'SELECT id, amount, currency, category, merchant, note, date, payment_method, photos FROM expenses WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    const row = result.rows[0];
    const next = {
      amount: amount !== undefined ? amount : row.amount,
      currency: currency !== undefined ? currency : row.currency,
      category: category !== undefined ? category : row.category,
      merchant: merchant !== undefined ? merchant : row.merchant,
      note: note !== undefined ? note : row.note,
      date: date !== undefined ? date : new Date(row.date),
      payment_method: paymentMethod !== undefined ? paymentMethod : row.payment_method,
      photos: photos !== undefined ? photos : (row.photos || []),
    };

    await query(
      `UPDATE expenses SET amount = $1, currency = $2, category = $3, merchant = $4, note = $5, date = $6, payment_method = $7, photos = $8, updated_at = NOW() WHERE id = $9`,
      [next.amount, next.currency, next.category, next.merchant, next.note, next.date, next.payment_method, JSON.stringify(next.photos), id]
    );

    const updated = {
      id,
      amount: next.amount,
      currency: next.currency,
      category: next.category,
      merchant: next.merchant,
      note: next.note,
      date: next.date.toISOString(),
      paymentMethod: next.payment_method,
      photos: next.photos,
    };
    const [resolved] = await resolvePhotoUrls([updated]);
    res.json(resolved);
  } catch (err) {
    console.error('PUT /api/expenses/:id:', err);
    res.status(500).json({ error: 'Failed to update expense' });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM expenses WHERE id = $1 RETURNING id', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }
    res.status(204).send();
  } catch (err) {
    console.error('DELETE /api/expenses/:id:', err);
    res.status(500).json({ error: 'Failed to delete expense' });
  }
});

function rowToExpense(row) {
  const date = row.date instanceof Date ? row.date : new Date(row.date);
  let photos = row.photos;
  if (typeof photos === 'string') {
    try {
      photos = JSON.parse(photos);
    } catch {
      photos = [];
    }
  }
  if (!Array.isArray(photos)) photos = [];

  return {
    id: row.id,
    amount: row.amount,
    currency: row.currency,
    category: row.category,
    merchant: row.merchant,
    note: row.note,
    date: date.toISOString(),
    paymentMethod: row.payment_method,
    photos,
  };
}

/** Resolve S3 keys in expense photos to presigned GET URLs; add photoKeys for client to send back on update. */
async function resolvePhotoUrls(expenses) {
  const withKeys = expenses.map((exp) => ({ ...exp, photoKeys: exp.photos || [] }));
  if (!isS3Configured()) return withKeys;
  return Promise.all(
    withKeys.map(async (exp) => {
      const photos = await Promise.all(
        (exp.photos || []).map((p) => {
          if (typeof p !== 'string') return p;
          if (p.startsWith('http://') || p.startsWith('https://')) return p;
          return getPresignedGetUrl(p);
        })
      );
      return { ...exp, photos };
    })
  );
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 11);
}

module.exports = router;
