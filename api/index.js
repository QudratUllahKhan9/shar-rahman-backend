// Vercel serverless entry — exports the Express app.
// DB connection + CORS are configured inside app.js (cached across invocations).
const app = require('../app');

module.exports = app;
