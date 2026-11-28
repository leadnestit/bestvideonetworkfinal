import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ClientStage,
  CrmClient,
  LeadRecord,
  LeadStatus,
  MediaItem,
  MessageRecord,
  MessageStatus,
  SiteContent,
} from '../src/types/cms.js';

export interface AdminAuthRecord {
  email: string;
  name: string;
  passwordHash: string;
  salt: string;
  createdAt: string;
}

export interface DatabaseState {
  adminAuth: AdminAuthRecord | null;
  siteContent: SiteContent;
  leads: LeadRecord[];
  messages: MessageRecord[];
  clients: CrmClient[];
}

export interface AdminTokenPayload {
  sub: string;
  email: string;
  name: string;
  exp: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessionSecret =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

export function getDefaultSiteContent(): SiteContent {
  return {
    images: {
      logoUrl: '',
      heroNinjaUrl: '/assets/aistudio/ninja_a5f18df3.png',
      resultsNinjaUrl: '',
      screens: {
        main: {
          label: 'Your business',
          ads: [
            '/assets/aistudio/ee58e210-8934-4462-aeda-1f1b5cebf9a2_5ff838ff.jpeg',
            '/assets/aistudio/57e0c1f2-87b2-445e-93be-b161a3571741_d97b0ede.jpeg',
          ],
        },
        cafe: {
          label: 'Café',
          ads: [
            '/assets/aistudio/8afb1b8b-2b45-4a77-9cbc-95b10e69d59e_79431afd.jpeg',
            '/assets/aistudio/2fe80b1c-2b2b-46c3-a28a-21301161df81_8ae905ad.jpeg',
          ],
        },
        barber: {
          label: 'Barbershop',
          ads: [
            '/assets/aistudio/f4ba0b62-eb42-4ee1-82e8-1aabd83b6fc5_62b5c1b4.jpeg',
            '/assets/aistudio/bcac2f54-56ad-49c5-b4de-2b41bd579fd1_04f970ad.jpeg',
          ],
        },
        gym: {
          label: 'Gym',
          ads: [
            '/assets/aistudio/2bb6dd1d-4538-4580-bf73-4b1ed668ad61_9fbc51e8.jpeg',
          ],
        },
      },
      ninjas: {
        strategy: '',
        content: '',
        network: '',
        tech: '',
        update: '',
        results: '',
      },
    },
    text: {
      heroEyebrow: 'Premium in-store video advertising',
      heroHeadlineStart: 'Get seen. Stay seen. ',
      heroHeadlineAccent: 'Grow local.',
      heroLead:
        'Your ad plays on our network of screens inside local businesses, reaching customers when they are already out and ready to buy.',
      heroPrimaryCta: 'Start your order',
      heroSecondaryCta: 'See pricing',
      ctaBandTitle: 'Let’s grow your business – together!',
      ctaBandSubtitle:
        'Pick a plan, tell us about your business, and we will take it from there.',
      contactPhone: '541-916-7446',
      contactEmail: 'info@bestvideonetwork.com',
      contactHours: 'Mon–Fri · 9:00 AM – 6:00 PM PT',
      contactArea: 'Medford, Central Point & Rogue Valley, Oregon',
      pricingStarterMonthly: '$350',
      pricingStarterContract: '$249',
      pricingStarterPromo: '$100',
      pricingPremierMonthly: '$665',
      pricingPremierContract: '$399',
      pricingPremierPromo: '$200',
      pricingVipMonthly: '$1,199',
      pricingVipContract: '$599',
      pricingVipPromo: '$300',
      footerAboutText:
        'Premium in-store video advertising that delivers real results for local businesses.',
      footerPartnerText:
        'Proudly hosted and powered by our partners - LeadNestIT.com & SignsDelivered.com',
    },
    updatedAt: new Date().toISOString(),
  };
}

export function isSafeMediaUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/')) {
    return !url.startsWith('//');
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function cleanText(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function sanitizeSiteContent(
  input: unknown,
  fallback: SiteContent,
): SiteContent {
  if (!input || typeof input !== 'object') return fallback;
  const raw = input as Record<string, unknown>;
  const rawImages =
    raw.images && typeof raw.images === 'object'
      ? (raw.images as Record<string, unknown>)
      : {};
  const rawText =
    raw.text && typeof raw.text === 'object'
      ? (raw.text as Record<string, unknown>)
      : {};

  const pickUrl = (val: unknown, prev: string): string => {
    if (typeof val !== 'string') return prev;
    const trimmed = val.trim().slice(0, 600);
    return isSafeMediaUrl(trimmed) ? trimmed : prev;
  };

  const rawScreens =
    rawImages.screens && typeof rawImages.screens === 'object'
      ? (rawImages.screens as Record<string, unknown>)
      : {};

  const parseScreen = (
    key: 'main' | 'cafe' | 'barber' | 'gym',
  ): {label: string; ads: string[]} => {
    const prev = fallback.images.screens[key];
    const entry = rawScreens[key];
    if (!entry || typeof entry !== 'object') return prev;
    const obj = entry as Record<string, unknown>;
    const label = cleanText(obj.label, 48) || prev.label;
    const ads = Array.isArray(obj.ads)
      ? obj.ads
          .filter((a): a is string => typeof a === 'string')
          .map((a) => a.trim().slice(0, 600))
          .filter((a) => a.length > 0 && isSafeMediaUrl(a))
          .slice(0, 8)
      : prev.ads;
    return {label, ads};
  };

  const rawNinjas =
    rawImages.ninjas && typeof rawImages.ninjas === 'object'
      ? (rawImages.ninjas as Record<string, unknown>)
      : {};

  const pickText = (
    key: keyof SiteContent['text'],
    maxLen = 300,
    allowEmpty = false,
  ): string => {
    const val = rawText[key];
    if (typeof val !== 'string') return fallback.text[key];
    const trimmed = val.trim().slice(0, maxLen);
    if (!trimmed && !allowEmpty) return fallback.text[key];
    return trimmed;
  };

  return {
    images: {
      logoUrl: pickUrl(rawImages.logoUrl, fallback.images.logoUrl),
      heroNinjaUrl: pickUrl(
        rawImages.heroNinjaUrl,
        fallback.images.heroNinjaUrl,
      ),
      resultsNinjaUrl: pickUrl(
        rawImages.resultsNinjaUrl,
        fallback.images.resultsNinjaUrl,
      ),
      screens: {
        main: parseScreen('main'),
        cafe: parseScreen('cafe'),
        barber: parseScreen('barber'),
        gym: parseScreen('gym'),
      },
      ninjas: {
        strategy: pickUrl(rawNinjas.strategy, fallback.images.ninjas.strategy),
        content: pickUrl(rawNinjas.content, fallback.images.ninjas.content),
        network: pickUrl(rawNinjas.network, fallback.images.ninjas.network),
        tech: pickUrl(rawNinjas.tech, fallback.images.ninjas.tech),
        update: pickUrl(rawNinjas.update, fallback.images.ninjas.update),
        results: pickUrl(rawNinjas.results, fallback.images.ninjas.results),
      },
    },
    text: {
      heroEyebrow: pickText('heroEyebrow', 120),
      heroHeadlineStart: pickText('heroHeadlineStart', 120),
      heroHeadlineAccent: pickText('heroHeadlineAccent', 80),
      heroLead: pickText('heroLead', 320),
      heroPrimaryCta: pickText('heroPrimaryCta', 48),
      heroSecondaryCta: pickText('heroSecondaryCta', 48),
      ctaBandTitle: pickText('ctaBandTitle', 140),
      ctaBandSubtitle: pickText('ctaBandSubtitle', 260),
      contactPhone: pickText('contactPhone', 48),
      contactEmail: pickText('contactEmail', 120),
      contactHours: pickText('contactHours', 120),
      contactArea: pickText('contactArea', 140),
      pricingStarterMonthly: pickText('pricingStarterMonthly', 24),
      pricingStarterContract: pickText('pricingStarterContract', 24),
      pricingStarterPromo: pickText('pricingStarterPromo', 24),
      pricingPremierMonthly: pickText('pricingPremierMonthly', 24),
      pricingPremierContract: pickText('pricingPremierContract', 24),
      pricingPremierPromo: pickText('pricingPremierPromo', 24),
      pricingVipMonthly: pickText('pricingVipMonthly', 24),
      pricingVipContract: pickText('pricingVipContract', 24),
      pricingVipPromo: pickText('pricingVipPromo', 24),
      footerAboutText: pickText('footerAboutText', 280),
      footerPartnerText: pickText('footerPartnerText', 240),
    },
    updatedAt: new Date().toISOString(),
  };
}

export class BvnStore {
  private readonly dataDir: string;
  private readonly uploadsDir: string;
  private readonly dbPath: string;
  private state: DatabaseState;

  constructor(baseDir: string) {
    this.dataDir = path.resolve(baseDir, 'data');
    this.uploadsDir = path.resolve(this.dataDir, 'uploads');
    this.dbPath = path.resolve(this.dataDir, 'bvn-db.json');
    fs.mkdirSync(this.dataDir, {recursive: true});
    fs.mkdirSync(this.uploadsDir, {recursive: true});
    this.state = this.loadState();
  }

  private loadState(): DatabaseState {
    const defaults = getDefaultSiteContent();
    if (!fs.existsSync(this.dbPath)) {
      const initial: DatabaseState = {
        adminAuth: null,
        siteContent: defaults,
        leads: [],
        messages: [],
        clients: [],
      };
      this.writeState(initial);
      return initial;
    }

    try {
      const raw = fs.readFileSync(this.dbPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      return {
        adminAuth: parsed.adminAuth || null,
        siteContent: sanitizeSiteContent(parsed.siteContent, defaults),
        leads: Array.isArray(parsed.leads) ? parsed.leads : [],
        messages: Array.isArray(parsed.messages) ? parsed.messages : [],
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
      };
    } catch {
      return {
        adminAuth: null,
        siteContent: defaults,
        leads: [],
        messages: [],
        clients: [],
      };
    }
  }

  private writeState(nextState: DatabaseState): void {
    const tmpPath = `${this.dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.dbPath);
    this.state = nextState;
  }

  getUploadsDir(): string {
    return this.uploadsDir;
  }

  // ---------- Authentication ----------

  getAuthStatus(): {
    configured: boolean;
    envOverride: boolean;
    adminEmail: string | null;
    adminName: string | null;
  } {
    const envOverride = Boolean(process.env.ADMIN_PASSCODE?.trim());
    return {
      configured: envOverride || Boolean(this.state.adminAuth?.passwordHash),
      envOverride,
      adminEmail: this.state.adminAuth?.email || null,
      adminName: this.state.adminAuth?.name || null,
    };
  }

  private hashPassword(password: string, salt: string): string {
    return crypto.scryptSync(password, salt, 64).toString('hex');
  }

  private safeEqualHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  }

  private safeEqualString(a: string, b: string): boolean {
    const da = crypto.createHash('sha256').update(a).digest();
    const db = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(da, db);
  }

  setupInitialAdmin(
    email: string,
    name: string,
    password: string,
  ): {token: string; admin: {email: string; name: string}} {
    if (
      process.env.ADMIN_PASSCODE?.trim() ||
      this.state.adminAuth?.passwordHash
    ) {
      throw new Error('Admin access is already configured.');
    }
    const cleanEmail = cleanText(email, 160).toLowerCase();
    const cleanName = cleanText(name, 100) || 'Admin';
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = this.hashPassword(password, salt);
    const adminAuth: AdminAuthRecord = {
      email: cleanEmail,
      name: cleanName,
      passwordHash,
      salt,
      createdAt: new Date().toISOString(),
    };
    this.writeState({...this.state, adminAuth});
    const token = this.issueToken({
      sub: 'admin',
      email: cleanEmail,
      name: cleanName,
    });
    return {token, admin: {email: cleanEmail, name: cleanName}};
  }

  loginAdmin(
    email: string,
    password: string,
  ): {token: string; admin: {email: string; name: string}} | null {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      if (!this.safeEqualString(password, envPasscode)) {
        return null;
      }
      const adminEmail =
        this.state.adminAuth?.email ||
        cleanText(email, 160) ||
        'admin@bestvideonetwork.com';
      const adminName = this.state.adminAuth?.name || 'BVN Admin';
      return {
        token: this.issueToken({sub: 'admin', email: adminEmail, name: adminName}),
        admin: {email: adminEmail, name: adminName},
      };
    }

    const auth = this.state.adminAuth;
    if (!auth) return null;
    if (
      email.trim() &&
      auth.email &&
      email.trim().toLowerCase() !== auth.email.toLowerCase()
    ) {
      return null;
    }
    const computed = this.hashPassword(password, auth.salt);
    if (!this.safeEqualHex(computed, auth.passwordHash)) {
      return null;
    }
    return {
      token: this.issueToken({
        sub: 'admin',
        email: auth.email,
        name: auth.name,
      }),
      admin: {email: auth.email, name: auth.name},
    };
  }

  changePassword(currentPassword: string, newPassword: string): boolean {
    if (process.env.ADMIN_PASSCODE?.trim()) {
      throw new Error(
        'Passcode is managed via server environment configuration.',
      );
    }
    const auth = this.state.adminAuth;
    if (!auth) return false;
    const computed = this.hashPassword(currentPassword, auth.salt);
    if (!this.safeEqualHex(computed, auth.passwordHash)) {
      return false;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = this.hashPassword(newPassword, salt);
    this.writeState({
      ...this.state,
      adminAuth: {...auth, passwordHash, salt},
    });
    return true;
  }

  private issueToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
    const fullPayload: AdminTokenPayload = {
      ...payload,
      exp: Date.now() + SESSION_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(fullPayload)).toString(
      'base64url',
    );
    const sig = crypto
      .createHmac('sha256', sessionSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token: string): AdminTokenPayload | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expected = crypto
      .createHmac('sha256', sessionSecret)
      .update(encoded)
      .digest('base64url');
    if (!this.safeEqualString(sig, expected)) return null;
    try {
      const payload = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8'),
      ) as AdminTokenPayload;
      if (!payload || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
        return null;
      }
      return payload;
    } catch {
      return null;
    }
  }

  // ---------- Site Content & Media ----------

  getSiteContent(): SiteContent {
    return this.state.siteContent;
  }

  updateSiteContent(nextInput: unknown): SiteContent {
    const updated = sanitizeSiteContent(nextInput, this.state.siteContent);
    this.writeState({...this.state, siteContent: updated});
    return updated;
  }

  resetSiteContent(): SiteContent {
    const defaults = getDefaultSiteContent();
    this.writeState({...this.state, siteContent: defaults});
    return defaults;
  }

  listMedia(): MediaItem[] {
    const files = fs.readdirSync(this.uploadsDir);
    const items: MediaItem[] = [];
    for (const file of files) {
      if (!/^[a-z0-9._-]+$/i.test(file)) continue;
      const resolved = path.resolve(this.uploadsDir, file);
      if (!resolved.startsWith(this.uploadsDir + path.sep)) continue;
      const stat = fs.statSync(resolved);
      if (!stat.isFile()) continue;
      items.push({
        filename: file,
        url: `/uploads/${file}`,
        size: stat.size,
        uploadedAt: stat.mtime.toISOString(),
      });
    }
    return items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  }

  saveUploadedImage(
    rawFilename: string,
    mimeType: string,
    dataBase64: string,
  ): MediaItem {
    const base64Clean = dataBase64.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    const buffer = Buffer.from(base64Clean, 'base64');
    if (!buffer.length || buffer.length > 6 * 1024 * 1024) {
      throw new Error('Image must be between 1 byte and 6 MB.');
    }

    const detectedExt = this.detectImageExtension(buffer, mimeType);
    if (!detectedExt) {
      throw new Error('Unsupported image file. Use PNG, JPG, WebP, or GIF.');
    }

    const baseName = path
      .basename(rawFilename || 'image', path.extname(rawFilename || ''))
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const safeName = `${baseName || 'bvn-media'}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${detectedExt}`;
    const targetPath = path.resolve(this.uploadsDir, safeName);
    if (!targetPath.startsWith(this.uploadsDir + path.sep)) {
      throw new Error('Invalid upload path.');
    }

    fs.writeFileSync(targetPath, buffer);
    return {
      filename: safeName,
      url: `/uploads/${safeName}`,
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    };
  }

  deleteMedia(filename: string): boolean {
    if (!/^[a-z0-9._-]+$/i.test(filename)) return false;
    const targetPath = path.resolve(this.uploadsDir, filename);
    if (!targetPath.startsWith(this.uploadsDir + path.sep)) return false;
    if (!fs.existsSync(targetPath)) return false;
    fs.unlinkSync(targetPath);
    return true;
  }

  private detectImageExtension(
    buf: Buffer,
    mimeType: string,
  ): 'png' | 'jpg' | 'webp' | 'gif' | null {
    const isPng =
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47;
    if (isPng && (!mimeType || mimeType === 'image/png')) return 'png';

    const isJpg =
      buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (
      isJpg &&
      (!mimeType || mimeType === 'image/jpeg' || mimeType === 'image/jpg')
    ) {
      return 'jpg';
    }

    const isGif =
      buf.length >= 6 &&
      buf.subarray(0, 4).toString('ascii') === 'GIF8';
    if (isGif && (!mimeType || mimeType === 'image/gif')) return 'gif';

    const isWebp =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (isWebp && (!mimeType || mimeType === 'image/webp')) return 'webp';

    return null;
  }

  // ---------- Leads / Orders ----------

  private upsertClientFromContact(input: {
    businessName: string;
    contactName: string;
    email: string;
    phone: string;
    city?: string;
    state?: string;
    plan?: string;
    source: string;
    noteText?: string;
  }): CrmClient {
    const now = new Date().toISOString();
    const emailLower = input.email.toLowerCase();
    const existingIdx = this.state.clients.findIndex(
      (c) =>
        (emailLower && c.email.toLowerCase() === emailLower) ||
        (input.businessName &&
          c.businessName.toLowerCase() === input.businessName.toLowerCase()),
    );

    const planPriceMap: Record<string, number> = {
      starter: 100,
      premier: 200,
      vip: 300,
    };

    if (existingIdx >= 0) {
      const existing = this.state.clients[existingIdx];
      const nextNotes = input.noteText
        ? [
            {
              id: crypto.randomUUID(),
              text: input.noteText,
              author: 'Website Sync',
              createdAt: now,
            },
            ...existing.notes,
          ]
        : existing.notes;
      const updated: CrmClient = {
        ...existing,
        businessName: existing.businessName || input.businessName,
        contactName: existing.contactName || input.contactName,
        phone: existing.phone || input.phone,
        city: existing.city || input.city || '',
        state: existing.state || input.state || '',
        plan: input.plan || existing.plan,
        monthlyValue:
          existing.monthlyValue ||
          (input.plan ? planPriceMap[input.plan] || 0 : 0),
        notes: nextNotes,
        updatedAt: now,
      };
      const clients = [...this.state.clients];
      clients[existingIdx] = updated;
      this.writeState({...this.state, clients});
      return updated;
    }

    const created: CrmClient = {
      id: `cli_${crypto.randomUUID().slice(0, 8)}`,
      businessName: input.businessName || input.contactName || 'Local Business',
      contactName: input.contactName || 'Prospect',
      email: input.email,
      phone: input.phone,
      city: input.city || '',
      state: input.state || '',
      stage: 'lead',
      plan: input.plan || 'premier',
      monthlyValue: input.plan ? planPriceMap[input.plan] || 0 : 0,
      screenCount: 0,
      nextFollowUp: '',
      source: input.source,
      tags: [input.source],
      notes: input.noteText
        ? [
            {
              id: crypto.randomUUID(),
              text: input.noteText,
              author: 'Website Sync',
              createdAt: now,
            },
          ]
        : [],
      createdAt: now,
      updatedAt: now,
    };
    this.writeState({...this.state, clients: [created, ...this.state.clients]});
    return created;
  }

  listLeads(): LeadRecord[] {
    return this.state.leads;
  }

  createLead(raw: Record<string, unknown>): LeadRecord {
    const now = new Date().toISOString();
    const businessName = cleanText(raw.businessName, 160);
    const contactName = cleanText(raw.contactName, 120);
    const phone = cleanText(raw.phone, 40);
    const email = cleanText(raw.email, 160);
    const plan = cleanText(raw.plan, 32).toLowerCase() || 'premier';
    const paymentOption = cleanText(raw.paymentOption, 32) || 'monthly';
    const addons = Array.isArray(raw.addons)
      ? raw.addons
          .filter((a): a is string => typeof a === 'string')
          .map((a) => cleanText(a, 100))
          .filter(Boolean)
          .slice(0, 10)
      : [];

    const client = this.upsertClientFromContact({
      businessName,
      contactName,
      email,
      phone,
      city: cleanText(raw.city, 80),
      state: cleanText(raw.state, 40),
      plan,
      source: 'Order Form',
      noteText: `Submitted order request for ${plan.toUpperCase()} plan (${paymentOption})${addons.length ? ` + add-ons: ${addons.join(', ')}` : ''}.`,
    });

    const lead: LeadRecord = {
      id: `lead_${crypto.randomUUID().slice(0, 8)}`,
      businessName,
      contactName,
      phone,
      email,
      address: cleanText(raw.address, 200),
      city: cleanText(raw.city, 80),
      state: cleanText(raw.state, 40),
      zip: cleanText(raw.zip, 20),
      plan,
      paymentOption,
      addons,
      serviceInterest: cleanText(raw.serviceInterest, 80) || undefined,
      signature: cleanText(raw.signature, 120),
      signedDate: cleanText(raw.signedDate, 32),
      status: 'new',
      notes: '',
      clientId: client.id,
      createdAt: now,
      updatedAt: now,
    };

    this.writeState({...this.state, leads: [lead, ...this.state.leads]});
    return lead;
  }

  updateLead(
    id: string,
    patch: {status?: LeadStatus; notes?: string},
  ): LeadRecord | null {
    const idx = this.state.leads.findIndex((l) => l.id === id);
    if (idx < 0) return null;
    const validStatuses: LeadStatus[] = [
      'new',
      'contacted',
      'qualified',
      'won',
      'archived',
    ];
    const current = this.state.leads[idx];
    const nextStatus =
      patch.status && validStatuses.includes(patch.status)
        ? patch.status
        : current.status;
    const nextNotes =
      typeof patch.notes === 'string'
        ? patch.notes.slice(0, 2000)
        : current.notes;
    const updated: LeadRecord = {
      ...current,
      status: nextStatus,
      notes: nextNotes,
      updatedAt: new Date().toISOString(),
    };
    const leads = [...this.state.leads];
    leads[idx] = updated;
    this.writeState({...this.state, leads});
    return updated;
  }

  deleteLead(id: string): boolean {
    const next = this.state.leads.filter((l) => l.id !== id);
    if (next.length === this.state.leads.length) return false;
    this.writeState({...this.state, leads: next});
    return true;
  }

  // ---------- Messages / Emails ----------

  listMessages(): MessageRecord[] {
    return this.state.messages;
  }

  createMessage(raw: Record<string, unknown>): MessageRecord {
    const now = new Date().toISOString();
    const name = cleanText(raw.name, 120);
    const businessName = cleanText(raw.businessName, 160);
    const email = cleanText(raw.email, 160);
    const phone = cleanText(raw.phone, 40);
    const topic = cleanText(raw.topic, 120) || 'General question';
    const message = cleanText(raw.message, 4000);

    const client = this.upsertClientFromContact({
      businessName,
      contactName: name,
      email,
      phone,
      source: 'Contact Form',
      noteText: `Sent website inquiry (${topic}): "${message.slice(0, 140)}${message.length > 140 ? '…' : ''}"`,
    });

    const record: MessageRecord = {
      id: `msg_${crypto.randomUUID().slice(0, 8)}`,
      name,
      businessName,
      email,
      phone,
      topic,
      message,
      status: 'unread',
      replyNote: '',
      clientId: client.id,
      createdAt: now,
      updatedAt: now,
    };

    this.writeState({
      ...this.state,
      messages: [record, ...this.state.messages],
    });
    return record;
  }

  updateMessage(
    id: string,
    patch: {status?: MessageStatus; replyNote?: string},
  ): MessageRecord | null {
    const idx = this.state.messages.findIndex((m) => m.id === id);
    if (idx < 0) return null;
    const validStatuses: MessageStatus[] = [
      'unread',
      'read',
      'replied',
      'archived',
    ];
    const current = this.state.messages[idx];
    const updated: MessageRecord = {
      ...current,
      status:
        patch.status && validStatuses.includes(patch.status)
          ? patch.status
          : current.status,
      replyNote:
        typeof patch.replyNote === 'string'
          ? patch.replyNote.slice(0, 2000)
          : current.replyNote,
      updatedAt: new Date().toISOString(),
    };
    const messages = [...this.state.messages];
    messages[idx] = updated;
    this.writeState({...this.state, messages});
    return updated;
  }

  deleteMessage(id: string): boolean {
    const next = this.state.messages.filter((m) => m.id !== id);
    if (next.length === this.state.messages.length) return false;
    this.writeState({...this.state, messages: next});
    return true;
  }

  // ---------- CRM Clients ----------

  listClients(): CrmClient[] {
    return this.state.clients;
  }

  createClient(raw: Record<string, unknown>): CrmClient {
    const now = new Date().toISOString();
    const validStages: ClientStage[] = [
      'lead',
      'contacted',
      'proposal',
      'active',
      'vip',
      'paused',
    ];
    const stageRaw = cleanText(raw.stage, 24) as ClientStage;
    const initialNote = cleanText(raw.initialNote, 1000);
    const client: CrmClient = {
      id: `cli_${crypto.randomUUID().slice(0, 8)}`,
      businessName: cleanText(raw.businessName, 160),
      contactName: cleanText(raw.contactName, 120),
      email: cleanText(raw.email, 160),
      phone: cleanText(raw.phone, 40),
      city: cleanText(raw.city, 80),
      state: cleanText(raw.state, 40),
      stage: validStages.includes(stageRaw) ? stageRaw : 'lead',
      plan: cleanText(raw.plan, 32) || 'premier',
      monthlyValue: Math.max(0, Number(raw.monthlyValue) || 0),
      screenCount: Math.max(0, Math.round(Number(raw.screenCount) || 0)),
      nextFollowUp: cleanText(raw.nextFollowUp, 32),
      source: cleanText(raw.source, 60) || 'Manual Entry',
      tags: Array.isArray(raw.tags)
        ? raw.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => cleanText(t, 30))
            .filter(Boolean)
            .slice(0, 8)
        : [],
      notes: initialNote
        ? [
            {
              id: crypto.randomUUID(),
              text: initialNote,
              author: 'Admin',
              createdAt: now,
            },
          ]
        : [],
      createdAt: now,
      updatedAt: now,
    };
    this.writeState({
      ...this.state,
      clients: [client, ...this.state.clients],
    });
    return client;
  }

  updateClient(
    id: string,
    raw: Record<string, unknown>,
  ): CrmClient | null {
    const idx = this.state.clients.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const current = this.state.clients[idx];
    const validStages: ClientStage[] = [
      'lead',
      'contacted',
      'proposal',
      'active',
      'vip',
      'paused',
    ];
    const stageRaw = cleanText(raw.stage, 24) as ClientStage;

    const updated: CrmClient = {
      ...current,
      businessName:
        typeof raw.businessName === 'string'
          ? cleanText(raw.businessName, 160) || current.businessName
          : current.businessName,
      contactName:
        typeof raw.contactName === 'string'
          ? cleanText(raw.contactName, 120)
          : current.contactName,
      email:
        typeof raw.email === 'string'
          ? cleanText(raw.email, 160)
          : current.email,
      phone:
        typeof raw.phone === 'string'
          ? cleanText(raw.phone, 40)
          : current.phone,
      city:
        typeof raw.city === 'string' ? cleanText(raw.city, 80) : current.city,
      state:
        typeof raw.state === 'string'
          ? cleanText(raw.state, 40)
          : current.state,
      stage: validStages.includes(stageRaw) ? stageRaw : current.stage,
      plan:
        typeof raw.plan === 'string'
          ? cleanText(raw.plan, 32) || current.plan
          : current.plan,
      monthlyValue:
        raw.monthlyValue !== undefined
          ? Math.max(0, Number(raw.monthlyValue) || 0)
          : current.monthlyValue,
      screenCount:
        raw.screenCount !== undefined
          ? Math.max(0, Math.round(Number(raw.screenCount) || 0))
          : current.screenCount,
      nextFollowUp:
        typeof raw.nextFollowUp === 'string'
          ? cleanText(raw.nextFollowUp, 32)
          : current.nextFollowUp,
      tags: Array.isArray(raw.tags)
        ? raw.tags
            .filter((t): t is string => typeof t === 'string')
            .map((t) => cleanText(t, 30))
            .filter(Boolean)
            .slice(0, 8)
        : current.tags,
      updatedAt: new Date().toISOString(),
    };

    const clients = [...this.state.clients];
    clients[idx] = updated;
    this.writeState({...this.state, clients});
    return updated;
  }

  addClientNote(id: string, text: string, author = 'Admin'): CrmClient | null {
    const idx = this.state.clients.findIndex((c) => c.id === id);
    if (idx < 0) return null;
    const clean = cleanText(text, 1500);
    if (!clean) return this.state.clients[idx];
    const now = new Date().toISOString();
    const current = this.state.clients[idx];
    const updated: CrmClient = {
      ...current,
      notes: [
        {id: crypto.randomUUID(), text: clean, author, createdAt: now},
        ...current.notes,
      ],
      updatedAt: now,
    };
    const clients = [...this.state.clients];
    clients[idx] = updated;
    this.writeState({...this.state, clients});
    return updated;
  }

  deleteClient(id: string): boolean {
    const next = this.state.clients.filter((c) => c.id !== id);
    if (next.length === this.state.clients.length) return false;
    this.writeState({...this.state, clients: next});
    return true;
  }
}
