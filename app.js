require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const certRoutes = require('./routes/certificates');

const app = express();

// CORS — frontend domain(s) allowed to call this API
const allowedOrigins = [
  process.env.FRONTEND_URL,            // e.g. https://shacpr-org-se.vercel.app
  'https://shacpr-org-se.vercel.app',
  'https://shar-rahman-deasboard.vercel.app/',
].filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin) || process.env.CORS_ALLOW_ALL === 'true') return cb(null, true);
      cb(new Error('Not allowed by CORS'));
    },
  })
);

app.use(express.json({ limit: '2mb' }));

// ---- MongoDB connection (cached — works locally AND on Vercel serverless) ----
let cached = global.__mongoCache;
if (!cached) cached = global.__mongoCache = { conn: null, promise: null };

async function connectDB() {
  if (cached.conn) return cached.conn;
  if (!cached.promise) {
    cached.promise = mongoose.connect(process.env.MONGODB_URI).then((m) => m);
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

// Connect BEFORE routes run (registered first = runs first)
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('DB connect error:', err.message);
    res.status(500).json({ error: 'Database connection failed' });
  }
});

// branding images (logo1.png, logo2.png, seal.png, sign1.png, sign2.png)
app.use('/branding', express.static(path.join(__dirname, 'branding')));

app.use('/api/certificates', certRoutes);

app.get('/api/health', (req, res) => res.json({ ok: true }));

module.exports = app;
