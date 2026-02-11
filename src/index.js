require('dotenv').config();
const express = require('express');
const cors = require('cors');
const expensesRouter = require('./routes/expenses');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/expenses', expensesRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

function getLocalIp() {
  const os = require('os');
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
}

app.listen(PORT, '0.0.0.0', () => {
  const localIp = getLocalIp();
  console.log(`Expense Logger API listening on http://0.0.0.0:${PORT}`);
  console.log('  Local:   http://localhost:' + PORT);
  if (localIp) {
    console.log('  LAN:     http://' + localIp + ':' + PORT + '  (use this in Expo Go .env as EXPO_PUBLIC_API_URL)');
  }
  console.log('  Health:  GET /health');
  console.log('  Expenses: GET/POST /api/expenses, GET/PUT/DELETE /api/expenses/:id');
});
