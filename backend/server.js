require('dotenv').config();
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const morgan     = require('morgan');
const rateLimit  = require('express-rate-limit');
const bodyParser = require('body-parser');
const fs         = require('fs');
const path       = require('path');
const { v4: uuidv4 } = require('uuid');
const { sanitizeInputs } = require('./middleware/validate');

const app = express();
app.set('trust proxy', 1);

// ── SECURITY HEADERS ───────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'"],
      styleSrc:   ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc:    ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc:     ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameSrc:   ["'none'"],
      objectSrc:  ["'none'"],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
}));

// ── CORS — whitelist only ──────────────────────
const defaultOrigins = [
  'http://localhost:8080',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
  'https://dealcycle.co',
  'https://www.dealcycle.co',
  'https://dealcycle.pages.dev',
];
const envOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins]));

app.use(cors({
  origin: (origin, cb) => {
    const isPagesPreview = Boolean(origin && /^https:\/\/[a-z0-9-]+\.dealcycle\.pages\.dev$/i.test(origin));
    const isTryCloudflare = Boolean(origin && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(origin));
    if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*') || isPagesPreview || isTryCloudflare) {
      return cb(null, true);
    }
    const err = new Error(`CORS blocked: ${origin}`);
    err.status = 403;
    cb(err);
  },
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','X-Correlation-Id'],
  credentials: true,
}));

// ── RATE LIMITING ──────────────────────────────
const authLimit = process.env.TEST_MODE === 'true' ? 1000 : 30;
const apiLimit = process.env.TEST_MODE === 'true' ? 10000 : 600;
app.use('/api/', rateLimit({ windowMs: 15*60*1000, max: apiLimit, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests' } }));
app.use('/api/auth/', rateLimit({ windowMs: 15*60*1000, max: authLimit, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts. Try again in 15 minutes.' } }));

// ── LOGGING ────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  const logsDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
  app.use(morgan('combined', { stream: fs.createWriteStream(path.join(logsDir, 'access.log'), { flags: 'a' }) }));
} else {
  app.use(morgan('dev'));
}

// ── BODY PARSING & SANITIZATION ────────────────
app.use(bodyParser.json({ limit: '10mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeInputs);

// ── CORRELATION ID ─────────────────────────────
app.use((req, res, next) => {
  req.correlationId = req.get('X-Correlation-Id') || `corr-${uuidv4()}`;
  res.setHeader('X-Correlation-Id', req.correlationId);
  next();
});

// ── STATIC FRONTEND (if present) ───────────────
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

// ── ROUTES ─────────────────────────────────────
const { protect, resolveOrganizationContext, adminOnly } = require('./middleware/auth');
const { requireModuleVisible } = require('./middleware/visibility');

app.use('/api/auth',           require('./routes/auth'));
app.use('/api/public/webinar', require('./routes/webinarPublic'));
app.use('/api/public',         require('./routes/public'));
app.use('/api/invitations',    require('./routes/invitations'));
app.use('/api/visibility',     protect, resolveOrganizationContext, require('./routes/visibility'));
app.use('/api/projects',       protect, resolveOrganizationContext, require('./routes/projects'));
app.use('/api/tasks',          protect, resolveOrganizationContext, requireModuleVisible('exec_tasks'), require('./routes/tasks'));
app.use('/api/field-ops',      protect, resolveOrganizationContext, requireModuleVisible('exec_tasks'), require('./routes/fieldOps'));
app.use('/api/site-visuals',   protect, resolveOrganizationContext, require('./routes/siteVisuals'));
app.use('/api/contracts',      protect, resolveOrganizationContext, requireModuleVisible('exec_contracts'), require('./routes/contracts'));
app.use('/api/permits',        protect, resolveOrganizationContext, requireModuleVisible('exec_permits'), require('./routes/permits'));
app.use('/api/capital',        protect, resolveOrganizationContext, requireModuleVisible(['exec_capital', 'lender_desk']), require('./routes/capital'));
app.use('/api/messages',       protect, resolveOrganizationContext, requireModuleVisible('exec_messages'), require('./routes/messages'));
app.use('/api/documents',      protect, resolveOrganizationContext, requireModuleVisible('exec_documents'), require('./routes/documents'));
app.use('/api/alerts',         protect, resolveOrganizationContext, requireModuleVisible('exec_alerts'), require('./routes/alerts'));
app.use('/api/team',           protect, resolveOrganizationContext, require('./routes/team'));
app.use('/api/audit',          protect, resolveOrganizationContext, require('./routes/audit'));
app.use('/api/governance',     protect, resolveOrganizationContext, require('./routes/governance'));
app.use('/api/relationships',  protect, resolveOrganizationContext, requireModuleVisible('relationships'), require('./routes/relationships'));
app.use('/api/properties',     protect, resolveOrganizationContext, require('./routes/properties'));
app.use('/api/opportunities',  protect, resolveOrganizationContext, requireModuleVisible(['pipeline', 'feasibility']), require('./routes/opportunities'));
app.use('/api/pipeline-deals', protect, resolveOrganizationContext, require('./routes/pipelineDeals'));
app.use('/api/agreements',     protect, resolveOrganizationContext, requireModuleVisible('exec_contracts'), require('./routes/agreements'));
app.use('/api/underwriting',   protect, resolveOrganizationContext, requireModuleVisible(['feasibility', 'lender_desk']), require('./routes/underwriting'));
app.use('/api/market-qap',     protect, resolveOrganizationContext, requireModuleVisible('market_qap'), require('./routes/marketQap'));
app.use('/api/obligations',    protect, resolveOrganizationContext, requireModuleVisible('exec_contracts'), require('./routes/obligations'));
app.use('/api/decisions',      protect, resolveOrganizationContext, require('./routes/decisions'));
app.use('/api/documents-vault',protect, resolveOrganizationContext, requireModuleVisible('exec_documents'), require('./routes/documentsVault'));
app.use('/api/intake',         protect, resolveOrganizationContext, require('./routes/intake'));
app.use('/api/finance',        protect, resolveOrganizationContext, requireModuleVisible(['exec_capital', 'lender_desk']), require('./routes/finance'));
app.use('/api/workspace',      protect, resolveOrganizationContext, require('./routes/workspace'));
app.use('/api/workforce',      protect, resolveOrganizationContext, requireModuleVisible('exec_workforce'), require('./routes/workforce'));
app.use('/api/automations',    protect, resolveOrganizationContext, requireModuleVisible('automations'), require('./routes/automations'));
app.use('/api/cycle',          protect, resolveOrganizationContext, require('./routes/cycleAi'));
app.use('/api/webinar',        protect, resolveOrganizationContext, require('./routes/webinar'));
app.use('/api/admin',          protect, resolveOrganizationContext, require('./routes/admin'));

// ── HEALTH CHECK (public) ──────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', env: process.env.NODE_ENV || 'development' });
});

// ── SPA / 404 HANDLER ──────────────────────────
app.use((req, res) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && fs.existsSync(path.join(publicDir, 'index.html'))) {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  res.status(404).json({ error: 'Not found' });
});

// ── ERROR HANDLER — no stack traces in production
app.use((err, req, res, next) => {
  const isDev = process.env.NODE_ENV !== 'production';
  console.error(`[ERROR] ${err.message}`);
  res.status(err.status || 500).json({
    error: isDev ? err.message : (err.status === 403 ? err.message : 'An error occurred'),
    ...(isDev && { stack: err.stack }),
  });
});

// ── START ──────────────────────────────────────
const { runMigrations } = require('./db/migrate');
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '127.0.0.1' : '0.0.0.0');

runMigrations().catch(err => {
  console.error('[DB] FATAL: migration failed on startup — refusing to serve traffic:', err.message);
  process.exit(1);
});

const server = app.listen(PORT, HOST, () => {
  console.log(`\nDeveloperOS API [${process.env.NODE_ENV||'development'}] running live on http://${HOST}:${PORT}\n`);
});

module.exports = { app, server };
