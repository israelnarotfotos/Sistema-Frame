import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';

dotenv.config();

// Initialize Firebase Admin ONLY for ID token verification (no IAM required)
if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}
const adminAuth = getAuth();

const ROOT_DIR = process.cwd();
const UPLOADS_DIR = path.resolve(ROOT_DIR, 'uploads');
const ORIGINALS_DIR = path.resolve(UPLOADS_DIR, 'originals');
const THUMBS_DIR = path.resolve(UPLOADS_DIR, 'thumbs');
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'frame-server-store.json');

for (const dir of [UPLOADS_DIR, ORIGINALS_DIR, THUMBS_DIR, DATA_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// Ephemeral fallback signing key when env var is not configured
const SIGNING_SECRET = process.env.FRAME_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface GallerySecurityRecord {
  photographerId: string;
  isPublic: boolean;
  isPublished: boolean;
  downloadsEnabled: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  updatedAt: string;
}

interface CompanionKeyRecord {
  id: string;
  photographerId: string;
  label: string;
  keyPrefix: string;
  keyHash: string;
  createdAt: string;
  lastUsedAt?: string;
}

interface PhotoFileRecord {
  photoId: string;
  photographerId: string;
  galleryId: string;
  eventId: string;
  originalFilename: string;
  internalFilename: string;
  originalRelPath: string;
  thumbRelPath: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  createdAt: string;
}

interface CompanionIngestEvent {
  id: string;
  photographerId: string;
  galleryId: string;
  photoId: string;
  filename: string;
  cameraModel: string;
  deviceName: string;
  fileSize: number;
  mimeType: string;
  storagePath: string;
  thumbnailPath: string;
  capturedAt: string;
  receivedAt: string;
  status: 'received' | 'duplicate';
}

interface ServerStore {
  galleryConfigs: Record<string, GallerySecurityRecord>;
  companionKeys: Record<string, CompanionKeyRecord>;
  photos: Record<string, PhotoFileRecord>;
  ingests: CompanionIngestEvent[];
}

function loadStore(): ServerStore {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerStore>;
      return {
        galleryConfigs: parsed.galleryConfigs || {},
        companionKeys: parsed.companionKeys || {},
        photos: parsed.photos || {},
        ingests: Array.isArray(parsed.ingests) ? parsed.ingests : [],
      };
    }
  } catch (err) {
    console.error('Failed to read server store:', err);
  }
  return { galleryConfigs: {}, companionKeys: {}, photos: {}, ingests: [] };
}

function saveStore(store: ServerStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function isSafeId(val: unknown): val is string {
  return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 140) || 'photo.jpg';
}

function resolveInside(baseDir: string, ...segments: string[]): string {
  const resolved = path.resolve(baseDir, ...segments);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid path traversal attempt');
  }
  return resolved;
}

function signToken(payload: Record<string, unknown>, ttlSeconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedToken(token: string): Record<string, unknown> | null {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const expected = crypto.createHmac('sha256', SIGNING_SECRET).update(body).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as Record<string, unknown>;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 40 * 1024 * 1024, // 40MB per file
    files: 2,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Formato de imagem não suportado. Use JPEG, PNG, WebP ou HEIC.'));
    }
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'frame-media-server' });
  });

  // Upload original + optional optimized preview thumbnail (Authenticated)
  app.post(
    '/api/photos/upload',
    requireAuth,
    upload.fields([
      { name: 'original', maxCount: 1 },
      { name: 'thumbnail', maxCount: 1 },
    ]),
    (req: AuthRequest, res: Response) => {
      try {
        const uid = req.user!.uid;
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const originalFile = files?.original?.[0];
        const thumbFile = files?.thumbnail?.[0];

        if (!originalFile) {
          res.status(400).json({ error: 'Arquivo original ausente.' });
          return;
        }

        const { galleryId, eventId, photoId } = req.body as Record<string, string>;
        if (!isSafeId(galleryId) || !isSafeId(eventId) || !isSafeId(photoId)) {
          res.status(400).json({ error: 'Identificadores de galeria, evento ou foto inválidos.' });
          return;
        }

        const store = loadStore();
        const sha256 = crypto.createHash('sha256').update(originalFile.buffer).digest('hex');

        // Duplicate prevention within the same gallery
        const duplicate = Object.values(store.photos).find(
          (p) => p.galleryId === galleryId && p.photographerId === uid && p.sha256 === sha256
        );
        if (duplicate) {
          res.status(409).json({
            error: 'Esta fotografia já foi enviada anteriormente para esta galeria.',
            duplicatePhotoId: duplicate.photoId,
          });
          return;
        }

        const cleanName = sanitizeFilename(originalFile.originalname);
        const ext = path.extname(cleanName) || '.jpg';
        const internalFilename = `${photoId}_${Date.now()}${ext}`;
        const thumbFilename = `${photoId}_thumb.jpg`;

        const origUserDir = resolveInside(ORIGINALS_DIR, uid, galleryId);
        const thumbUserDir = resolveInside(THUMBS_DIR, uid, galleryId);
        fs.mkdirSync(origUserDir, { recursive: true });
        fs.mkdirSync(thumbUserDir, { recursive: true });

        const origFullPath = resolveInside(origUserDir, internalFilename);
        const thumbFullPath = resolveInside(thumbUserDir, thumbFilename);

        fs.writeFileSync(origFullPath, originalFile.buffer);
        fs.writeFileSync(thumbFullPath, thumbFile ? thumbFile.buffer : originalFile.buffer);

        const originalRelPath = `${uid}/${galleryId}/${internalFilename}`;
        const thumbRelPath = `${uid}/${galleryId}/${thumbFilename}`;
        const thumbnailUrl = `/api/media/thumb/${uid}/${galleryId}/${thumbFilename}`;

        store.photos[photoId] = {
          photoId,
          photographerId: uid,
          galleryId,
          eventId,
          originalFilename: originalFile.originalname.slice(0, 240),
          internalFilename,
          originalRelPath,
          thumbRelPath,
          mimeType: originalFile.mimetype,
          fileSize: originalFile.size,
          sha256,
          createdAt: new Date().toISOString(),
        };
        saveStore(store);

        res.status(201).json({
          photoId,
          internalFilename,
          storagePath: `/api/photos/${photoId}/download`,
          thumbnailPath: thumbnailUrl,
          fileSize: originalFile.size,
          mimeType: originalFile.mimetype,
          sha256,
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Falha ao processar o envio da fotografia.' });
      }
    }
  );

  // Serve optimized thumbnails safely with path confinement
  app.get('/api/media/thumb/:uid/:galleryId/:filename', (req: Request, res: Response) => {
    try {
      const { uid, galleryId, filename } = req.params;
      if (!isSafeId(uid) || !isSafeId(galleryId) || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
        res.status(400).json({ error: 'Parâmetros de mídia inválidos.' });
        return;
      }
      const filePath = resolveInside(THUMBS_DIR, uid, galleryId, filename);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Miniatura não encontrada.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Acesso inválido.' });
    }
  });

  // Sync gallery publication/download/password configuration from authenticated photographer
  app.post('/api/galleries/:galleryId/config', requireAuth, (req: AuthRequest, res: Response) => {
    const { galleryId } = req.params;
    if (!isSafeId(galleryId)) {
      res.status(400).json({ error: 'ID de galeria inválido.' });
      return;
    }
    const { isPublic, isPublished, downloadsEnabled, password, clearPassword } = req.body as {
      isPublic?: boolean;
      isPublished?: boolean;
      downloadsEnabled?: boolean;
      password?: string;
      clearPassword?: boolean;
    };

    const store = loadStore();
    const existing = store.galleryConfigs[galleryId];
    if (existing && existing.photographerId !== req.user!.uid) {
      res.status(403).json({ error: 'Acesso negado a esta galeria.' });
      return;
    }

    const updated: GallerySecurityRecord = {
      photographerId: req.user!.uid,
      isPublic: typeof isPublic === 'boolean' ? isPublic : existing?.isPublic ?? true,
      isPublished: typeof isPublished === 'boolean' ? isPublished : existing?.isPublished ?? true,
      downloadsEnabled: typeof downloadsEnabled === 'boolean' ? downloadsEnabled : existing?.downloadsEnabled ?? true,
      passwordSalt: existing?.passwordSalt,
      passwordHash: existing?.passwordHash,
      updatedAt: new Date().toISOString(),
    };

    if (clearPassword) {
      delete updated.passwordSalt;
      delete updated.passwordHash;
    } else if (typeof password === 'string' && password.trim().length > 0) {
      if (password.trim().length < 4 || password.trim().length > 64) {
        res.status(400).json({ error: 'A senha da galeria deve ter entre 4 e 64 caracteres.' });
        return;
      }
      const hashed = hashPassword(password.trim());
      updated.passwordSalt = hashed.salt;
      updated.passwordHash = hashed.hash;
    }

    store.galleryConfigs[galleryId] = updated;
    saveStore(store);

    res.json({
      ok: true,
      hasPassword: Boolean(updated.passwordHash),
    });
  });

  // Unlock password-protected gallery and issue HMAC token
  app.post('/api/galleries/:galleryId/unlock', (req: Request, res: Response) => {
    const { galleryId } = req.params;
    if (!isSafeId(galleryId)) {
      res.status(400).json({ error: 'ID de galeria inválido.' });
      return;
    }
    const { password } = req.body as { password?: string };
    if (typeof password !== 'string' || !password.trim()) {
      res.status(400).json({ error: 'Informe a senha da galeria.' });
      return;
    }

    const store = loadStore();
    const cfg = store.galleryConfigs[galleryId];
    if (!cfg || !cfg.passwordHash || !cfg.passwordSalt) {
      // No server password set; grant token if public
      const unlockToken = signToken({ galleryId, scope: 'gallery_guest' }, 12 * 3600);
      res.json({ unlocked: true, unlockToken });
      return;
    }

    const ok = verifyPasswordHash(password.trim(), cfg.passwordSalt, cfg.passwordHash);
    if (!ok) {
      res.status(403).json({ error: 'Senha incorreta. Tente novamente.' });
      return;
    }

    const unlockToken = signToken({ galleryId, scope: 'gallery_guest' }, 12 * 3600);
    res.json({ unlocked: true, unlockToken });
  });

  // Sync photo manifest for password-protected galleries (owner-only)
  app.post('/api/galleries/:galleryId/manifest', requireAuth, (req: AuthRequest, res: Response) => {
    const { galleryId } = req.params;
    if (!isSafeId(galleryId)) {
      res.status(400).json({ error: 'ID de galeria inválido.' });
      return;
    }
    const { photos } = req.body as { photos?: Array<Record<string, unknown>> };
    if (!Array.isArray(photos)) {
      res.status(400).json({ error: 'Lista de fotografias inválida.' });
      return;
    }
    const store = loadStore();
    const cfg = store.galleryConfigs[galleryId];
    if (cfg && cfg.photographerId !== req.user!.uid) {
      res.status(403).json({ error: 'Acesso negado.' });
      return;
    }
    (store as ServerStore & { protectedManifests?: Record<string, unknown[]> }).protectedManifests =
      (store as ServerStore & { protectedManifests?: Record<string, unknown[]> }).protectedManifests || {};
    (store as ServerStore & { protectedManifests: Record<string, unknown[]> }).protectedManifests[galleryId] = photos.slice(0, 500);
    saveStore(store);
    res.json({ ok: true });
  });

  // Retrieve photos for a password-protected gallery only after valid unlock token
  app.get('/api/galleries/:galleryId/protected-photos', (req: Request, res: Response) => {
    const { galleryId } = req.params;
    if (!isSafeId(galleryId)) {
      res.status(400).json({ error: 'ID de galeria inválido.' });
      return;
    }
    const unlockHeader = (req.headers['x-gallery-token'] as string) || '';
    const verified = unlockHeader ? verifySignedToken(unlockHeader) : null;
    if (!verified || verified.scope !== 'gallery_guest' || verified.galleryId !== galleryId) {
      res.status(403).json({ error: 'Token de desbloqueio inválido ou expirado.' });
      return;
    }
    const store = loadStore() as ServerStore & { protectedManifests?: Record<string, unknown[]> };
    const photos = store.protectedManifests?.[galleryId] || [];
    res.json({ photos });
  });

  // Protected original photo download (enforces gallery permissions, password unlock, or owner auth)
  app.get('/api/photos/:photoId/download', async (req: Request, res: Response) => {
    try {
      const { photoId } = req.params;
      if (!isSafeId(photoId)) {
        res.status(400).json({ error: 'Identificador de foto inválido.' });
        return;
      }

      const store = loadStore();
      const record = store.photos[photoId];
      if (!record) {
        res.status(404).json({ error: 'Arquivo original não encontrado.' });
        return;
      }

      let authorized = false;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const decoded = await adminAuth.verifyIdToken(authHeader.slice('Bearer '.length).trim());
          if (decoded.uid === record.photographerId) {
            authorized = true;
          }
        } catch {
          // Fallback to guest authorization checks
        }
      }

      if (!authorized) {
        const cfg = store.galleryConfigs[record.galleryId];
        if (cfg && cfg.isPublic && cfg.isPublished && cfg.downloadsEnabled) {
          if (cfg.passwordHash) {
            const unlockHeader = (req.headers['x-gallery-token'] as string) || (req.query.unlock as string) || '';
            const verified = unlockHeader ? verifySignedToken(unlockHeader) : null;
            if (verified && verified.scope === 'gallery_guest' && verified.galleryId === record.galleryId) {
              authorized = true;
            }
          } else {
            authorized = true;
          }
        }
      }

      if (!authorized) {
        res.status(403).json({ error: 'Downloads desabilitados ou acesso não autorizado para esta galeria.' });
        return;
      }

      const fullPath = resolveInside(ORIGINALS_DIR, record.originalRelPath);
      if (!fs.existsSync(fullPath)) {
        res.status(404).json({ error: 'Arquivo não encontrado no armazenamento.' });
        return;
      }

      const downloadName = sanitizeFilename(record.originalFilename);
      res.setHeader('Content-Disposition', `attachment; filename="FRAME_${downloadName}"`);
      res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
      res.sendFile(fullPath);
    } catch (err) {
      console.error('Download error:', err);
      res.status(500).json({ error: 'Erro ao preparar o download da fotografia.' });
    }
  });

  // Delete stored files when a photo is deleted by the owner
  app.delete('/api/photos/:photoId', requireAuth, (req: AuthRequest, res: Response) => {
    const { photoId } = req.params;
    if (!isSafeId(photoId)) {
      res.status(400).json({ error: 'ID inválido.' });
      return;
    }
    const store = loadStore();
    const record = store.photos[photoId];
    if (!record) {
      res.json({ ok: true });
      return;
    }
    if (record.photographerId !== req.user!.uid) {
      res.status(403).json({ error: 'Acesso negado.' });
      return;
    }

    try {
      const origPath = resolveInside(ORIGINALS_DIR, record.originalRelPath);
      const thumbPath = resolveInside(THUMBS_DIR, record.thumbRelPath);
      if (fs.existsSync(origPath)) fs.unlinkSync(origPath);
      if (fs.existsSync(thumbPath)) fs.unlinkSync(thumbPath);
    } catch (err) {
      console.error('File cleanup error:', err);
    }

    delete store.photos[photoId];
    saveStore(store);
    res.json({ ok: true });
  });

  // iOS Companion API Keys management (Stage 5 foundation)
  app.get('/api/companion/keys', requireAuth, (req: AuthRequest, res: Response) => {
    const store = loadStore();
    const list = Object.values(store.companionKeys)
      .filter((k) => k.photographerId === req.user!.uid)
      .map(({ id, label, keyPrefix, createdAt, lastUsedAt }) => ({
        id,
        label,
        keyPrefix,
        createdAt,
        lastUsedAt,
      }));
    res.json({ keys: list });
  });

  app.post('/api/companion/keys', requireAuth, (req: AuthRequest, res: Response) => {
    const label = typeof req.body?.label === 'string' && req.body.label.trim()
      ? req.body.label.trim().slice(0, 80)
      : 'iPhone 14 · Canon EOS R8 Companion';
    const rawKey = `frm_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const id = `key_${crypto.randomBytes(8).toString('hex')}`;

    const store = loadStore();
    store.companionKeys[keyHash] = {
      id,
      photographerId: req.user!.uid,
      label,
      keyPrefix: rawKey.slice(0, 16) + '...',
      keyHash,
      createdAt: new Date().toISOString(),
    };
    saveStore(store);

    res.status(201).json({
      id,
      label,
      apiKey: rawKey, // Returned once upon creation
      keyPrefix: store.companionKeys[keyHash].keyPrefix,
      createdAt: store.companionKeys[keyHash].createdAt,
    });
  });

  app.delete('/api/companion/keys/:keyId', requireAuth, (req: AuthRequest, res: Response) => {
    const { keyId } = req.params;
    const store = loadStore();
    const entry = Object.entries(store.companionKeys).find(
      ([, v]) => v.id === keyId && v.photographerId === req.user!.uid
    );
    if (!entry) {
      res.status(404).json({ error: 'Chave não encontrada.' });
      return;
    }
    delete store.companionKeys[entry[0]];
    saveStore(store);
    res.json({ ok: true });
  });

  // Real ingestion endpoint prepared for native Swift iOS companion app
  app.post('/api/v1/ingest', upload.single('file'), (req: Request, res: Response) => {
    try {
      const apiKey = req.headers['x-frame-api-key'];
      if (typeof apiKey !== 'string' || !apiKey.trim()) {
        res.status(401).json({ error: 'Header x-frame-api-key obrigatório.' });
        return;
      }

      const keyHash = crypto.createHash('sha256').update(apiKey.trim()).digest('hex');
      const store = loadStore();
      const keyRecord = store.companionKeys[keyHash];
      if (!keyRecord) {
        res.status(401).json({ error: 'Chave de integração iOS inválida.' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Campo multipart "file" ausente.' });
        return;
      }

      const galleryId = req.body.galleryId;
      const eventId = req.body.eventId || galleryId;
      const cameraModel = typeof req.body.cameraModel === 'string' ? req.body.cameraModel.slice(0, 80) : 'Canon EOS R8';
      const deviceName = typeof req.body.deviceName === 'string' ? req.body.deviceName.slice(0, 80) : 'iPhone 14';
      const capturedAt = typeof req.body.capturedAt === 'string' ? req.body.capturedAt.slice(0, 64) : new Date().toISOString();

      if (!isSafeId(galleryId) || !isSafeId(eventId)) {
        res.status(400).json({ error: 'galleryId inválido.' });
        return;
      }

      const sha256 = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const duplicate = Object.values(store.photos).find(
        (p) => p.galleryId === galleryId && p.photographerId === keyRecord.photographerId && p.sha256 === sha256
      );

      keyRecord.lastUsedAt = new Date().toISOString();

      if (duplicate) {
        const dupEvent: CompanionIngestEvent = {
          id: `ing_${crypto.randomBytes(6).toString('hex')}`,
          photographerId: keyRecord.photographerId,
          galleryId,
          photoId: duplicate.photoId,
          filename: file.originalname,
          cameraModel,
          deviceName,
          fileSize: file.size,
          mimeType: file.mimetype,
          storagePath: `/api/photos/${duplicate.photoId}/download`,
          thumbnailPath: `/api/media/thumb/${duplicate.thumbRelPath}`,
          capturedAt,
          receivedAt: new Date().toISOString(),
          status: 'duplicate',
        };
        store.ingests.unshift(dupEvent);
        store.ingests = store.ingests.slice(0, 100);
        saveStore(store);
        res.status(200).json({ duplicate: true, photoId: duplicate.photoId });
        return;
      }

      const photoId = `ph_${crypto.randomBytes(10).toString('hex')}`;
      const cleanName = sanitizeFilename(file.originalname);
      const ext = path.extname(cleanName) || '.jpg';
      const internalFilename = `${photoId}_${Date.now()}${ext}`;
      const thumbFilename = `${photoId}_thumb.jpg`;

      const origDir = resolveInside(ORIGINALS_DIR, keyRecord.photographerId, galleryId);
      const thumbDir = resolveInside(THUMBS_DIR, keyRecord.photographerId, galleryId);
      fs.mkdirSync(origDir, { recursive: true });
      fs.mkdirSync(thumbDir, { recursive: true });

      fs.writeFileSync(resolveInside(origDir, internalFilename), file.buffer);
      fs.writeFileSync(resolveInside(thumbDir, thumbFilename), file.buffer);

      const originalRelPath = `${keyRecord.photographerId}/${galleryId}/${internalFilename}`;
      const thumbRelPath = `${keyRecord.photographerId}/${galleryId}/${thumbFilename}`;
      const thumbnailPath = `/api/media/thumb/${thumbRelPath}`;
      const storagePath = `/api/photos/${photoId}/download`;

      store.photos[photoId] = {
        photoId,
        photographerId: keyRecord.photographerId,
        galleryId,
        eventId,
        originalFilename: file.originalname.slice(0, 240),
        internalFilename,
        originalRelPath,
        thumbRelPath,
        mimeType: file.mimetype,
        fileSize: file.size,
        sha256,
        createdAt: new Date().toISOString(),
      };

      const ingestEvent: CompanionIngestEvent = {
        id: `ing_${crypto.randomBytes(6).toString('hex')}`,
        photographerId: keyRecord.photographerId,
        galleryId,
        photoId,
        filename: file.originalname.slice(0, 240),
        cameraModel,
        deviceName,
        fileSize: file.size,
        mimeType: file.mimetype,
        storagePath,
        thumbnailPath,
        capturedAt,
        receivedAt: new Date().toISOString(),
        status: 'received',
      };
      store.ingests.unshift(ingestEvent);
      store.ingests = store.ingests.slice(0, 100);
      saveStore(store);

      res.status(201).json({
        photoId,
        internalFilename,
        storagePath,
        thumbnailPath,
        fileSize: file.size,
        mimeType: file.mimetype,
        sha256,
        capturedAt,
      });
    } catch (err) {
      console.error('Companion ingest error:', err);
      res.status(500).json({ error: 'Erro interno na ingestão da imagem.' });
    }
  });

  app.get('/api/companion/ingests', requireAuth, (req: AuthRequest, res: Response) => {
    const store = loadStore();
    const items = store.ingests.filter((item) => item.photographerId === req.user!.uid);
    res.json({ ingests: items });
  });

  // Multer error handler
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError || err.message.includes('Formato de imagem')) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(3000, '0.0.0.0', () => {
    console.log('FRAME server listening on http://0.0.0.0:3000');
  });
}

startServer().catch((err) => {
  console.error('Failed to start FRAME server:', err);
  process.exit(1);
});
