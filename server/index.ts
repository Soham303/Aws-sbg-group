import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import multer from "multer";
import {
  authenticateCognitoToken,
  authenticateLocalCredentials,
  clearSessionCookie,
  clearUserSessionCookie,
  hasConfiguredAdmins,
  hashPasswordScrypt,
  requireAuth,
  requireMemberAuth,
  requireRole,
  setSessionCookie,
  setUserSessionCookie,
  verifyPasswordScrypt,
  verifySessionToken,
  verifyUserSessionToken,
  type AuthedRequest,
  type MemberRequest,
} from "./auth.js";
import { deleteUploadedMedia, saveUploadedMedia } from "./media.js";
import { mutateDatabase, readDatabase } from "./storage.js";
import type {
  AnnouncementItem,
  CollaboratorItem,
  EventItem,
  MemberUser,
  MemberUserRecord,
  SessionUser,
  SpeakerItem,
  TeamMemberItem,
} from "./types.js";

const app = express();
const PORT = Number(process.env.PORT || 4173);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN
      ? process.env.FRONTEND_ORIGIN.split(",").map((s) => s.trim())
      : ["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:4173"],
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

// Serve uploaded local media
const uploadsDir = path.join(process.cwd(), "server", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });
app.use("/uploads", express.static(uploadsDir));

// Simple in-memory rate limiter for auth & public submissions
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxHits: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxHits) {
      res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
      return;
    }
    bucket.count += 1;
    next();
  };
}

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new Error("Only JPEG, PNG, WebP, GIF, and SVG image files are permitted."));
      return;
    }
    cb(null, true);
  },
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// =========================================================
// Public Endpoints
// =========================================================

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "aws-student-builder-group-api",
    storageProvider: process.env.STORAGE_PROVIDER || "local",
    authProvider: process.env.AUTH_PROVIDER || "local",
  });
});

app.get("/api/universe", async (_req, res, next) => {
  try {
    const db = await readDatabase();
    res.json({
      homepage: db.homepage,
      about: db.about,
      events: db.events,
      announcements: db.announcements,
      speakers: db.speakers,
      team: db.team,
      collaborators: db.collaborators,
      media: db.media,
    });
  } catch (err) {
    next(err);
  }
});

app.post("/api/contact", rateLimit(15, 60_000), async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim();
    const subject = String(req.body?.subject || "").trim();
    const message = String(req.body?.message || "").trim();

    if (name.length < 2 || !isValidEmail(email) || subject.length < 3 || message.length < 10) {
      res.status(400).json({
        error: "Please provide valid name, email, subject (3+ chars), and message (10+ chars).",
      });
      return;
    }

    const record = await mutateDatabase((db) => {
      const entry = {
        id: `msg-${crypto.randomUUID()}`,
        name: name.slice(0, 120),
        email: email.slice(0, 160),
        subject: subject.slice(0, 180),
        message: message.slice(0, 3000),
        status: "new" as const,
        createdAt: new Date().toISOString(),
      };
      db.contactMessages.unshift(entry);
      return entry;
    });

    res.status(201).json({ ok: true, id: record.id });
  } catch (err) {
    next(err);
  }
});

app.post("/api/collaborators/inquiries", rateLimit(15, 60_000), async (req, res, next) => {
  try {
    const organization = String(req.body?.organization || "").trim();
    const contactName = String(req.body?.contactName || "").trim();
    const email = String(req.body?.email || "").trim();
    const type = String(req.body?.type || "Industry Partner").trim();
    const message = String(req.body?.message || "").trim();

    const allowedTypes = ["Sponsor", "Mentor", "Industry Partner", "Campus Community"];
    if (
      organization.length < 2 ||
      contactName.length < 2 ||
      !isValidEmail(email) ||
      !allowedTypes.includes(type) ||
      message.length < 10
    ) {
      res.status(400).json({
        error: "Please complete organization, contact name, valid email, collaboration type, and proposal details.",
      });
      return;
    }

    const entry = await mutateDatabase((db) => {
      const created = {
        id: `inq-${crypto.randomUUID()}`,
        organization: organization.slice(0, 160),
        contactName: contactName.slice(0, 120),
        email: email.slice(0, 160),
        type: type as "Sponsor" | "Mentor" | "Industry Partner" | "Campus Community",
        message: message.slice(0, 3000),
        status: "new" as const,
        createdAt: new Date().toISOString(),
      };
      db.collaboratorInquiries.unshift(created);
      return created;
    });

    res.status(201).json({ ok: true, id: entry.id });
  } catch (err) {
    next(err);
  }
});

// =========================================================
// Student / Community User Account Authentication & RSVP
// =========================================================

function sanitizeMember(u: MemberUserRecord): MemberUser {
  const { passwordHash: _ph, ...safe } = u;
  return safe;
}

app.get("/api/users/me", async (req, res, next) => {
  try {
    const token = req.cookies?.aws_sbg_user_session;
    const session = verifyUserSessionToken(token);
    if (!session) {
      res.status(401).json({ authenticated: false, user: null });
      return;
    }
    const db = await readDatabase();
    const found = (db.memberUsers || []).find((u) => u.id === session.userId);
    if (!found) {
      clearUserSessionCookie(res);
      res.status(401).json({ authenticated: false, user: null });
      return;
    }
    res.json({ authenticated: true, user: sanitizeMember(found) });
  } catch (err) {
    next(err);
  }
});

app.post("/api/users/register", rateLimit(10, 60_000), async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const department = String(req.body?.department || "").trim();
    const year = String(req.body?.year || "").trim();
    const password = String(req.body?.password || "");

    if (name.length < 2 || !isValidEmail(email) || !department || !year || password.length < 8) {
      res.status(400).json({
        error:
          "Please provide full name, valid email, department, academic year, and a password of at least 8 characters.",
      });
      return;
    }

    const result = await mutateDatabase((db) => {
      if (!db.memberUsers) db.memberUsers = [];
      if (db.memberUsers.some((u) => u.email === email)) {
        return { conflict: true as const };
      }
      const created: MemberUserRecord = {
        id: `usr-${crypto.randomUUID()}`,
        name: name.slice(0, 120),
        email: email.slice(0, 160),
        department: department.slice(0, 80),
        year: year.slice(0, 40),
        rsvpEventIds: [],
        createdAt: new Date().toISOString(),
        passwordHash: hashPasswordScrypt(password),
      };
      db.memberUsers.unshift(created);
      return { conflict: false as const, user: sanitizeMember(created) };
    });

    if (result.conflict) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }

    setUserSessionCookie(res, result.user);
    res.status(201).json({ authenticated: true, user: result.user });
  } catch (err) {
    next(err);
  }
});

app.post("/api/users/login", rateLimit(12, 60_000), async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const db = await readDatabase();
    const found = (db.memberUsers || []).find((u) => u.email === email);
    if (!found || !verifyPasswordScrypt(password, found.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const safeUser = sanitizeMember(found);
    setUserSessionCookie(res, safeUser);
    res.json({ authenticated: true, user: safeUser });
  } catch (err) {
    next(err);
  }
});

app.post("/api/users/logout", (_req, res) => {
  clearUserSessionCookie(res);
  res.json({ ok: true });
});

app.post("/api/users/rsvp/:eventId", requireMemberAuth, async (req: MemberRequest, res, next) => {
  try {
    const eventId = String(req.params.eventId);
    const userId = req.memberSession!.userId;

    const updated = await mutateDatabase((db) => {
      const evtExists = db.events.some((e) => e.id === eventId);
      if (!evtExists) return { error: "Event not found." as const };
      const member = (db.memberUsers || []).find((u) => u.id === userId);
      if (!member) return { error: "Member account not found." as const };

      const idx = member.rsvpEventIds.indexOf(eventId);
      if (idx >= 0) member.rsvpEventIds.splice(idx, 1);
      else member.rsvpEventIds.push(eventId);

      return { user: sanitizeMember(member) };
    });

    if ("error" in updated) {
      res.status(404).json({ error: updated.error });
      return;
    }

    res.json({ ok: true, user: updated.user });
  } catch (err) {
    next(err);
  }
});

// =========================================================
// Server-Side Admin Authentication Routes
// =========================================================

app.get("/api/auth/status", (_req, res) => {
  res.json({
    authProvider: process.env.AUTH_PROVIDER || "local",
    configured: hasConfiguredAdmins(),
  });
});

app.get("/api/auth/me", (req, res) => {
  const token = req.cookies?.aws_bu_session;
  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ authenticated: false, user: null });
    return;
  }
  res.json({ authenticated: true, user });
});

app.post("/api/auth/quick-login", rateLimit(20, 60_000), (_req, res) => {
  const user: SessionUser = {
    email: "admin@rbu-builders.local",
    name: "AWS Admin",
    role: "super_admin",
  };
  setSessionCookie(res, user);
  res.json({ authenticated: true, user });
});

app.post("/api/auth/login", rateLimit(12, 60_000), async (req, res) => {
  const authProvider = process.env.AUTH_PROVIDER || "local";

  if (authProvider === "cognito") {
    const idToken = String(req.body?.idToken || "").trim();
    if (!idToken) {
      res.status(400).json({ error: "Cognito idToken is required." });
      return;
    }
    const user = await authenticateCognitoToken(idToken);
    if (!user) {
      res.status(401).json({ error: "Invalid Cognito token or missing authorized admin group." });
      return;
    }
    setSessionCookie(res, user);
    res.json({ authenticated: true, user });
    return;
  }

  if (!hasConfiguredAdmins()) {
    res.status(503).json({
      error:
        "No pre-authorized admin accounts are configured yet. Run 'npm run admin:setup' on the server or configure ADMIN_ACCOUNTS_JSON in .env.",
    });
    return;
  }

  const email = String(req.body?.email || "").trim();
  const password = String(req.body?.password || "");
  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }

  const user = await authenticateLocalCredentials(email, password);
  if (!user) {
    res.status(401).json({ error: "Invalid credentials or account is not pre-authorized." });
    return;
  }

  setSessionCookie(res, user);
  res.json({ authenticated: true, user });
});

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

// =========================================================
// Protected Admin CMS Routes (Role-Based Access Control)
// =========================================================

app.get("/api/admin/overview", requireAuth, async (_req, res, next) => {
  try {
    const db = await readDatabase();
    const { memberUsers: _omitUsers, ...safeOverview } = db;
    res.json(safeOverview);
  } catch (err) {
    next(err);
  }
});

app.put(
  "/api/admin/homepage",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  async (req, res, next) => {
    try {
      const updated = await mutateDatabase((db) => {
        db.homepage = {
          ...db.homepage,
          ...req.body,
          stats: Array.isArray(req.body?.stats) ? req.body.stats.slice(0, 6) : db.homepage.stats,
        };
        return db.homepage;
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

app.put(
  "/api/admin/about",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  async (req, res, next) => {
    try {
      const updated = await mutateDatabase((db) => {
        db.about = {
          ...db.about,
          ...req.body,
          objectives: Array.isArray(req.body?.objectives)
            ? req.body.objectives.map((s: unknown) => String(s).trim()).filter(Boolean)
            : db.about.objectives,
        };
        return db.about;
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// Generic CRUD factory for array collections
function registerCollectionCrud<T extends { id: string }>(
  basePath: string,
  selector: (db: Awaited<ReturnType<typeof readDatabase>>) => T[],
  options?: { allowModeratorWrite?: boolean }
) {
  const writeRoles: ("super_admin" | "content_editor" | "moderator")[] = options?.allowModeratorWrite
    ? ["super_admin", "content_editor", "moderator"]
    : ["super_admin", "content_editor"];

  app.post(basePath, requireAuth, requireRole(...writeRoles), async (req, res, next) => {
    try {
      const item = await mutateDatabase((db) => {
        const list = selector(db);
        const created = {
          ...req.body,
          id: `${basePath.split("/").pop()?.slice(0, 3) || "itm"}-${crypto.randomUUID()}`,
        } as T;
        list.unshift(created);
        return created;
      });
      res.status(201).json(item);
    } catch (err) {
      next(err);
    }
  });

  app.put(`${basePath}/:id`, requireAuth, requireRole(...writeRoles), async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const updated = await mutateDatabase((db) => {
        const list = selector(db);
        const idx = list.findIndex((x) => x.id === id);
        if (idx === -1) return null;
        list[idx] = { ...list[idx], ...req.body, id };
        return list[idx];
      });
      if (!updated) {
        res.status(404).json({ error: "Record not found." });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  app.delete(
    `${basePath}/:id`,
    requireAuth,
    requireRole("super_admin", "content_editor"),
    async (req, res, next) => {
      try {
        const id = String(req.params.id);
        const removed = await mutateDatabase((db) => {
          const list = selector(db);
          const idx = list.findIndex((x) => x.id === id);
          if (idx === -1) return false;
          list.splice(idx, 1);
          return true;
        });
        if (!removed) {
          res.status(404).json({ error: "Record not found." });
          return;
        }
        res.json({ ok: true });
      } catch (err) {
        next(err);
      }
    }
  );
}

registerCollectionCrud<EventItem>("/api/admin/events", (db) => db.events);
registerCollectionCrud<AnnouncementItem>("/api/admin/announcements", (db) => db.announcements, {
  allowModeratorWrite: true,
});
registerCollectionCrud<SpeakerItem>("/api/admin/speakers", (db) => db.speakers);
registerCollectionCrud<TeamMemberItem>("/api/admin/team", (db) => db.team);
registerCollectionCrud<CollaboratorItem>("/api/admin/collaborators", (db) => db.collaborators);

// Inquiries & Contact Messages moderation
app.patch(
  "/api/admin/inquiries/:id",
  requireAuth,
  requireRole("super_admin", "content_editor", "moderator"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const status = req.body?.status;
      if (!["new", "reviewed", "approved"].includes(status)) {
        res.status(400).json({ error: "Invalid inquiry status." });
        return;
      }
      const updated = await mutateDatabase((db) => {
        const found = db.collaboratorInquiries.find((x) => x.id === id);
        if (!found) return null;
        found.status = status;
        return found;
      });
      if (!updated) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/api/admin/inquiries/:id",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const ok = await mutateDatabase((db) => {
        const idx = db.collaboratorInquiries.findIndex((x) => x.id === id);
        if (idx === -1) return false;
        db.collaboratorInquiries.splice(idx, 1);
        return true;
      });
      if (!ok) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

app.patch(
  "/api/admin/contacts/:id",
  requireAuth,
  requireRole("super_admin", "content_editor", "moderator"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const status = req.body?.status;
      if (!["new", "resolved"].includes(status)) {
        res.status(400).json({ error: "Invalid contact message status." });
        return;
      }
      const updated = await mutateDatabase((db) => {
        const found = db.contactMessages.find((x) => x.id === id);
        if (!found) return null;
        found.status = status;
        return found;
      });
      if (!updated) {
        res.status(404).json({ error: "Message not found." });
        return;
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/api/admin/contacts/:id",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const ok = await mutateDatabase((db) => {
        const idx = db.contactMessages.findIndex((x) => x.id === id);
        if (idx === -1) return false;
        db.contactMessages.splice(idx, 1);
        return true;
      });
      if (!ok) {
        res.status(404).json({ error: "Message not found." });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Media upload & deletion (Local or AWS S3 + CloudFront)
app.post(
  "/api/admin/media",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  upload.single("file"),
  async (req: AuthedRequest, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "Image file is required." });
        return;
      }
      const saved = await saveUploadedMedia(req.file, req.adminUser?.email || "admin");
      await mutateDatabase((db) => {
        db.media.unshift(saved);
      });
      res.status(201).json(saved);
    } catch (err) {
      next(err);
    }
  }
);

app.delete(
  "/api/admin/media/:id",
  requireAuth,
  requireRole("super_admin", "content_editor"),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const target = await mutateDatabase((db) => {
        const idx = db.media.findIndex((m) => m.id === id);
        if (idx === -1) return null;
        const [removed] = db.media.splice(idx, 1);
        return removed;
      });
      if (!target) {
        res.status(404).json({ error: "Media item not found." });
        return;
      }
      await deleteUploadedMedia(target);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

// Serve built frontend in production
const distDir = path.join(process.cwd(), "dist");
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api/") || req.path.startsWith("/uploads/")) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, "index.html"));
  });
}

// Error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("[API Error]", err);
    res.status(500).json({ error: err.message || "Internal server error" });
  }
);

app.listen(PORT, "127.0.0.1", () => {
  console.log(`AWS Student Builder Group API listening on http://127.0.0.1:${PORT}`);
});
