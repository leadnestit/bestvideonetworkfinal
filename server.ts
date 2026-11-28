import 'dotenv/config';
import express, {type NextFunction, type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {BvnStore, cleanText} from './server/store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

interface AuthedRequest extends Request {
  admin?: {sub: string; email: string; name: string};
}

async function startServer() {
  const app = express();
  const store = new BvnStore(__dirname);
  const uploadsDir = store.getUploadsDir();

  app.set('trust proxy', 1);

  // Baseline security headers (keep iframe compatibility intact)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // In-memory brute-force protection for admin authentication endpoints
  const authAttempts = new Map<string, {count: number; resetAt: number}>();
  const AUTH_WINDOW_MS = 15 * 60 * 1000;
  const AUTH_MAX_FAILS = 5;

  const getClientIp = (req: Request): string =>
    (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 80);

  const checkAuthRateLimit = (
    req: Request,
    res: Response,
  ): string | null => {
    const ip = getClientIp(req);
    const now = Date.now();
    const record = authAttempts.get(ip);
    if (record && record.resetAt > now && record.count >= AUTH_MAX_FAILS) {
      const waitMins = Math.max(1, Math.ceil((record.resetAt - now) / 60000));
      res.status(429).json({
        error: `Too many sign-in attempts. Please wait ${waitMins} minute${waitMins === 1 ? '' : 's'} and try again.`,
      });
      return null;
    }
    if (record && record.resetAt <= now) {
      authAttempts.delete(ip);
    }
    return ip;
  };

  const recordAuthFailure = (ip: string): void => {
    const now = Date.now();
    const current = authAttempts.get(ip);
    if (!current || current.resetAt <= now) {
      authAttempts.set(ip, {count: 1, resetAt: now + AUTH_WINDOW_MS});
    } else {
      current.count += 1;
    }
  };

  // Serve uploaded media files safely inside data/uploads
  app.get('/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!/^[a-z0-9._-]+$/i.test(filename)) {
      res.status(400).json({error: 'Invalid filename.'});
      return;
    }
    const resolved = path.resolve(uploadsDir, filename);
    if (!resolved.startsWith(uploadsDir + path.sep)) {
      res.status(403).json({error: 'Forbidden path.'});
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({error: 'File not found.'});
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Upload endpoint uses a higher JSON body limit strictly for image base64 payloads
  const uploadJsonParser = express.json({limit: '9mb'});
  const apiJsonParser = express.json({limit: '1mb'});

  const requireAdmin = (
    req: AuthedRequest,
    res: Response,
    next: NextFunction,
  ) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      res.status(401).json({error: 'Authentication required.'});
      return;
    }
    const payload = store.verifyToken(token);
    if (!payload) {
      res.status(401).json({error: 'Session expired or invalid.'});
      return;
    }
    req.admin = {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
    };
    next();
  };

  // Public health & site content endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.get('/api/site-content', (_req, res) => {
    res.json(store.getSiteContent());
  });

  app.post('/api/leads', apiJsonParser, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const businessName = cleanText(body.businessName, 160);
    const contactName = cleanText(body.contactName, 120);
    const email = cleanText(body.email, 160);
    const phone = cleanText(body.phone, 40);

    if (!businessName || !contactName || !email || !phone) {
      res.status(400).json({
        error: 'Business name, contact name, phone, and email are required.',
      });
      return;
    }
    const lead = store.createLead(body);
    res.status(201).json({ok: true, lead});
  });

  app.post('/api/messages', apiJsonParser, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const name = cleanText(body.name, 120);
    const email = cleanText(body.email, 160);
    const message = cleanText(body.message, 4000);

    if (!name || !email || !message) {
      res.status(400).json({
        error: 'Name, email, and message are required.',
      });
      return;
    }
    const record = store.createMessage(body);
    res.status(201).json({ok: true, message: record});
  });

  // Admin auth endpoints
  app.get('/api/admin/auth-status', (_req, res) => {
    res.json(store.getAuthStatus());
  });

  app.post('/api/admin/setup', apiJsonParser, (req, res) => {
    const ip = checkAuthRateLimit(req, res);
    if (!ip) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const email = cleanText(body.email, 160);
    const name = cleanText(body.name, 100);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      res.status(400).json({error: 'Please enter a valid admin email.'});
      return;
    }
    if (password.length < 8) {
      res
        .status(400)
        .json({error: 'Password must be at least 8 characters long.'});
      return;
    }

    try {
      const result = store.setupInitialAdmin(email, name || 'Admin', password);
      authAttempts.delete(ip);
      res.status(201).json(result);
    } catch (err) {
      recordAuthFailure(ip);
      res.status(403).json({
        error:
          err instanceof Error ? err.message : 'Admin setup is unavailable.',
      });
    }
  });

  app.post('/api/admin/login', apiJsonParser, (req, res) => {
    const ip = checkAuthRateLimit(req, res);
    if (!ip) return;
    const body = (req.body || {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!password) {
      res.status(400).json({error: 'Password is required.'});
      return;
    }
    const result = store.loginAdmin(email, password);
    if (!result) {
      recordAuthFailure(ip);
      res.status(401).json({error: 'Invalid admin email or password.'});
      return;
    }
    authAttempts.delete(ip);
    res.json(result);
  });

  app.get('/api/admin/me', requireAdmin, (req: AuthedRequest, res) => {
    res.json({admin: req.admin, authStatus: store.getAuthStatus()});
  });

  app.post(
    '/api/admin/change-password',
    requireAdmin,
    apiJsonParser,
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const currentPassword =
        typeof body.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword =
        typeof body.newPassword === 'string' ? body.newPassword : '';
      if (newPassword.length < 8) {
        res
          .status(400)
          .json({error: 'New password must be at least 8 characters.'});
        return;
      }
      try {
        const changed = store.changePassword(currentPassword, newPassword);
        if (!changed) {
          res.status(400).json({error: 'Current password is incorrect.'});
          return;
        }
        res.json({ok: true});
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Cannot change password.',
        });
      }
    },
  );

  // Protected CMS site content & media endpoints
  app.put(
    '/api/admin/site-content',
    requireAdmin,
    apiJsonParser,
    (req, res) => {
      const updated = store.updateSiteContent(req.body);
      res.json(updated);
    },
  );

  app.post(
    '/api/admin/site-content/reset',
    requireAdmin,
    apiJsonParser,
    (_req, res) => {
      const reset = store.resetSiteContent();
      res.json(reset);
    },
  );

  app.get('/api/admin/media', requireAdmin, (_req, res) => {
    res.json({items: store.listMedia()});
  });

  app.post(
    '/api/admin/upload',
    requireAdmin,
    uploadJsonParser,
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const filename = cleanText(body.filename, 120) || 'image';
      const mimeType = cleanText(body.mimeType, 60).toLowerCase();
      const dataBase64 =
        typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
      if (!dataBase64) {
        res.status(400).json({error: 'Missing image payload.'});
        return;
      }
      try {
        const item = store.saveUploadedImage(filename, mimeType, dataBase64);
        res.status(201).json({item});
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Upload failed.',
        });
      }
    },
  );

  app.delete('/api/admin/media/:filename', requireAdmin, (req, res) => {
    const ok = store.deleteMedia(String(req.params.filename || ''));
    if (!ok) {
      res.status(404).json({error: 'Media file not found.'});
      return;
    }
    res.json({ok: true});
  });

  // Protected Leads / Orders endpoints
  app.get('/api/admin/leads', requireAdmin, (_req, res) => {
    res.json({leads: store.listLeads()});
  });

  app.patch('/api/admin/leads/:id', requireAdmin, apiJsonParser, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const updated = store.updateLead(String(req.params.id || ''), {
      status:
        typeof body.status === 'string'
          ? (body.status as Parameters<typeof store.updateLead>[1]['status'])
          : undefined,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
    });
    if (!updated) {
      res.status(404).json({error: 'Lead not found.'});
      return;
    }
    res.json({lead: updated});
  });

  app.delete('/api/admin/leads/:id', requireAdmin, (req, res) => {
    const ok = store.deleteLead(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({error: 'Lead not found.'});
      return;
    }
    res.json({ok: true});
  });

  // Protected Contact Messages / Emails endpoints
  app.get('/api/admin/messages', requireAdmin, (_req, res) => {
    res.json({messages: store.listMessages()});
  });

  app.patch(
    '/api/admin/messages/:id',
    requireAdmin,
    apiJsonParser,
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const updated = store.updateMessage(String(req.params.id || ''), {
        status:
          typeof body.status === 'string'
            ? (body.status as Parameters<
                typeof store.updateMessage
              >[1]['status'])
            : undefined,
        replyNote:
          typeof body.replyNote === 'string' ? body.replyNote : undefined,
      });
      if (!updated) {
        res.status(404).json({error: 'Message not found.'});
        return;
      }
      res.json({message: updated});
    },
  );

  app.delete('/api/admin/messages/:id', requireAdmin, (req, res) => {
    const ok = store.deleteMessage(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({error: 'Message not found.'});
      return;
    }
    res.json({ok: true});
  });

  // Protected CRM Client endpoints
  app.get('/api/admin/clients', requireAdmin, (_req, res) => {
    res.json({clients: store.listClients()});
  });

  app.post('/api/admin/clients', requireAdmin, apiJsonParser, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    if (!cleanText(body.businessName, 160) && !cleanText(body.contactName, 120)) {
      res.status(400).json({error: 'Business name or contact name is required.'});
      return;
    }
    const client = store.createClient(body);
    res.status(201).json({client});
  });

  app.patch(
    '/api/admin/clients/:id',
    requireAdmin,
    apiJsonParser,
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const updated = store.updateClient(String(req.params.id || ''), body);
      if (!updated) {
        res.status(404).json({error: 'Client not found.'});
        return;
      }
      res.json({client: updated});
    },
  );

  app.post(
    '/api/admin/clients/:id/notes',
    requireAdmin,
    apiJsonParser,
    (req: AuthedRequest, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const text = cleanText(body.text, 1500);
      if (!text) {
        res.status(400).json({error: 'Note text is required.'});
        return;
      }
      const updated = store.addClientNote(
        String(req.params.id || ''),
        text,
        req.admin?.name || 'Admin',
      );
      if (!updated) {
        res.status(404).json({error: 'Client not found.'});
        return;
      }
      res.json({client: updated});
    },
  );

  app.delete('/api/admin/clients/:id', requireAdmin, (req, res) => {
    const ok = store.deleteClient(String(req.params.id || ''));
    if (!ok) {
      res.status(404).json({error: 'Client not found.'});
      return;
    }
    res.json({ok: true});
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    path.basename(__filename) === 'server.js';

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
    }
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server running on http://${HOST}:${PORT}`);
  });
}

startServer();
