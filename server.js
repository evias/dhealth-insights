const express = require('express');
const path = require('path');
const fs = require('fs');
const config = require('./api/config');
const { createLogger } = require('./api/logger');
const { apiKeyAuth } = require('./api/middleware/auth');
const { insightsDb } = require('./api/database');
const { encodeAttributeJSON } = require('./api/encoder');

const app = express();
const bindHost = config.server.bindHost;
const bindPort = config.server.bindPort;
const buildType = config.server.buildType || 'development';
const log = createLogger('http');

// Middleware to parse JSON with sanity cap of 1Mb
app.use(express.json({ limit: '1mb' }));

// Serve bulletin board
app.get('/', (req, res) => {
  // TODO: SSR-FEED and SSR-DATA for better SEO/GEO
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Serve bulletin component (SSR)
app.get('/components/bulletin.html', (req, res) => {
  const BULLETIN_TMPL = fs.readFileSync(
    path.join(__dirname, 'components', 'bulletin.html'), 'utf8'
  );

  try {
    const { id, idx } = req.query;
    if (isNaN(parseInt(idx)) || ! /^[a-z0-9-_]{1,64}$/i.test(id)) {
      return res.status(400).json({ error: 'Invalid Request' });
    }

    const bulletin = insightsDb.getBulletinByID(id);
    if (!bulletin) {
      // do not make this a 404 - keep it opaque to outsiders.
      return res.status(400).json({ error: 'Invalid Request' });
    }

    const vars = {
      "TPL_BULLETIN_IDX": idx,
      "TPL_BULLETIN": encodeAttributeJSON(bulletin),
    };

    const bulletinHtml = BULLETIN_TMPL.replace(/__([A-Z0-9_]+)__/g, (_, key) =>
      vars[key] ?? ''
    )

    res.type("text/html").send(bulletinHtml);
  } catch (error) {
    log.error('Error rendering bulletin:', { error: error.message });
    res.status(500).json({ error: 'Failed to render bulletin' });
  }
});

// TODO: enable per-bulletin pages
// app.get('/bulletin/:id', (req, res) => {
//   res.sendFile(path.join(__dirname, 'index.html'));
// });

// TODO: enable per-tag pages
// app.get('/tag/:id', (req, res) => {
//   res.sendFile(path.join(__dirname, 'index.html'));
// });

// Serve SEO/Crawler files
app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400'); // 1 day
  res.sendFile(path.join(__dirname, 'robots.txt'));
});
app.get('/sitemap.xml', (req, res) => {
  res.set('Cache-Control', 'public, max-age=86400'); // 1 day
  res.sendFile(path.join(__dirname, 'sitemap.xml'));
});

// Logs API routes
const logsApi = require('./api/routes/logs');
app.use('/api/v1/logs', logsApi);

// System API routes
const systemApi = require('./api/routes/system');
app.use('/api/v1/system', systemApi);

// Bulletin API routes
const bulletinsApi = require('./api/routes/bulletins');
app.use('/api/v1/bulletins', bulletinsApi);

// Ads API routes
const adsApi = require('./api/routes/ads');
app.use('/api/v1/ads', adsApi);

// Mailer API routes
const mailsApi = require('./api/routes/mails');
app.use('/api/v1/mails', mailsApi);

// Serve assets
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// GROUP: protected write operations
const protected = express.Router();
protected.use(apiKeyAuth);

const writerApi = require('./api/routes/writer');
protected.use('/', writerApi);
// END GROUP: protected write operations

app.use('/api/v1/writer', protected);

// catch-all, kthxbye.
//
// NOTE: currently using express@v4.x which allows bare wildcards. When
// upgrading to express@v5.x, the wilcard must be named: e.g.:
// app.get('*wildcard', (req,res) => {})
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(bindPort, bindHost, async () => {
  log.info(`Server started in ${buildType} mode`);
  log.info(`Server listening at http://${bindHost}:${bindPort}`);
});
