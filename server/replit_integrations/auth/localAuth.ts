import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import session from "express-session";
import connectPg from "connect-pg-simple";
import type { Express, RequestHandler } from "express";
import { authStorage } from "./storage";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";

// Legacy SHA-256 hash for transparent migration
function sha256Hash(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

function isBcryptHash(hash: string): boolean {
  return hash.startsWith("$2a$") || hash.startsWith("$2b$");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000;
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false,
    ttl: sessionTtl,
    tableName: "sessions",
  });

  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable is required in production");
  }
  if (!secret) {
    console.warn("WARNING: SESSION_SECRET not set, using insecure default for development");
  }

  return session({
    secret: secret ?? "local-dev-secret",
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: sessionTtl,
    },
  });
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Too many attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

export async function setupAuth(app: Express) {
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  passport.use(new LocalStrategy(
    { usernameField: "username", passwordField: "password" },
    async (username, password, done) => {
      try {
        const user = await authStorage.getUserByUsername(username);
        if (!user || !user.password) {
          return done(null, false, { message: user && !user.password ? "This account uses Google sign-in" : "Invalid username or password" });
        }

        // Transparent bcrypt migration: detect SHA-256 vs bcrypt
        if (isBcryptHash(user.password)) {
          const valid = await comparePassword(password, user.password);
          if (!valid) return done(null, false, { message: "Invalid username or password" });
        } else {
          // Legacy SHA-256 hash
          if (user.password !== sha256Hash(password)) {
            return done(null, false, { message: "Invalid username or password" });
          }
          // Upgrade to bcrypt
          const newHash = await hashPassword(password);
          await authStorage.upsertUser({ ...user, password: newHash });
        }

        return done(null, user);
      } catch (err) {
        return done(err);
      }
    }
  ));

  passport.serializeUser((user: any, cb) => cb(null, user.id));
  passport.deserializeUser(async (id: string, cb) => {
    try {
      const user = await authStorage.getUser(id);
      // If the user no longer exists, silently invalidate the session
      // instead of throwing "Failed to deserialize user out of session".
      if (!user) return cb(null, false);
      cb(null, user);
    } catch (err) {
      // Swallow deserialization errors and treat as logged-out, so a
      // stale/bad cookie never bricks the whole site.
      console.warn("deserializeUser error, clearing session:", err);
      cb(null, false);
    }
  });

  app.post("/api/login", authLimiter, passport.authenticate("local"), (req, res) => {
    res.json({ ok: true, user: req.user });
  });

  app.post("/api/register", authLimiter, async (req, res) => {
    const { username, password, email, firstName, lastName } = req.body;
    try {
      const existing = await authStorage.getUserByUsername(username);
      if (existing) {
        return res.status(400).json({ message: "Username already taken" });
      }
      const hashedPassword = await hashPassword(password);
      const user = await authStorage.upsertUser({
        id: crypto.randomUUID(),
        username,
        password: hashedPassword,
        email,
        firstName,
        lastName,
        profileImageUrl: null,
      });
      req.login(user, (err) => {
        if (err) return res.status(500).json({ message: "Login failed" });
        res.status(201).json({ ok: true, user });
      });
    } catch (err) {
      res.status(500).json({ message: "Registration failed" });
    }
  });

  // Google OAuth (only if credentials are configured)
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    passport.use(new GoogleStrategy({
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: "/api/auth/google/callback",
    }, async (_accessToken, _refreshToken, profile, done) => {
      try {
        const googleId = profile.id;
        const email = profile.emails?.[0]?.value;

        // 1. Check if user exists by googleId
        let user = await authStorage.getUserByGoogleId(googleId);
        if (user) return done(null, user);

        // 2. Check if user exists by email — link accounts
        if (email) {
          user = await authStorage.getUserByEmail(email);
          if (user) {
            user = await authStorage.upsertUser({ ...user, googleId });
            return done(null, user);
          }
        }

        // 3. Create new user (no password)
        user = await authStorage.upsertUser({
          id: crypto.randomUUID(),
          googleId,
          email: email || null,
          firstName: profile.name?.givenName || null,
          lastName: profile.name?.familyName || null,
          profileImageUrl: profile.photos?.[0]?.value || null,
          username: email || `google_${googleId}`,
          password: null,
        });
        return done(null, user);
      } catch (err) {
        return done(err as Error);
      }
    }));

    app.get("/api/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

    app.get("/api/auth/google/callback",
      passport.authenticate("google", { failureRedirect: "/" }),
      (_req, res) => {
        res.redirect("/ladder");
      }
    );
  }

  app.get("/api/logout", (req, res) => {
    req.logout(() => res.redirect("/"));
  });
}

export const isAuthenticated: RequestHandler = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  res.status(401).json({ message: "Unauthorized" });
};

export const isAdmin: RequestHandler = (req, res, next) => {
  if (req.isAuthenticated() && (req.user as any).isAdmin) return next();
  res.status(403).json({ message: "Forbidden: admin access required" });
};
