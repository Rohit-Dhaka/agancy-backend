PROJECT: Agency Management Platform. 4 repos: backend, software, website, blog.
Rules file: docs/AGENTS.shared.md (pasted below). I write in Hinglish; reply in simple Hinglish,
code/comments/commits in English. Plan first, one file (or 2-3 small files) at a time, wait for "next".
Only give BACKEND code for now. Do not add packages without asking.

BACKEND STACK: Node.js, Express 5, MongoDB (Mongoose 9), TypeScript 7 (strict), Zod 4, tsx for dev.
tsconfig: module/moduleResolution = node16 (commonjs package). Env via src/config/env.ts (Zod).
Path: /e/agancy/backend. Windows + Git Bash.

DONE (all typechecked, server runs, /api/v1/health works):
- Root: package.json (scripts dev/build/start/typecheck), tsconfig.json, .gitignore, .env.example
- config: env.ts, db.ts, cors.ts, cookies.ts, permission-modules.ts
- utils: app-error.ts, api-response.ts, async-handler.ts, password.ts, jwt.ts
- middlewares: error-handler.ts, not-found.ts, validate.ts, rate-limiter.ts, auth.ts, permission.ts
- types: express.d.ts (req.user = Express.AuthUser)
- routes/index.ts (privateRouter, publicRouter, health), app.ts, server.ts
- modules/roles/roles.model.ts, modules/users/users.model.ts
- modules/audit-logs/audit-logs.model.ts + audit-logs.service.ts (logAudit())
- modules/auth/session.model.ts, auth.validation.ts, auth.service.ts (login, refresh rotation, logout, getProfile)
- auth.controller.ts + auth.routes.ts (login, refresh, logout, me; mount in routes/index.ts; loginLimiter on login; set/clear cookies via config/cookies.ts)
- src/scripts/seed-super-admin.ts + "seed" script in package.json (uses SUPER_ADMIN_* from .env)

KEY DECISIONS:
- Response shape {success,message,data,meta} / {success:false,error:{code,message,details}}
- Access token 15m + refresh token 7d in httpOnly cookies (refresh cookie path /api/v1/auth)
- Refresh tokens stored hashed in sessions collection, rotation + reuse detection
- One Super Admin (partial unique index), no role, bypasses permissions
- Permissions: module-wise view/create/edit/delete, list in permission-modules.ts
- User status: pending -> active (admin approves), inactive blocked
- Audit log is append-only, redacts passwords/tokens, logs only changed fields on update
- Soft delete (isDeleted, deletedAt) on business data




THEN Step 3: forgot password (email link), email OTP 2FA, user invite + temp password + approve,
users CRUD, roles CRUD, active sessions list + logout everywhere, change password.
THEN modules one by one: CRM, Website & Content (with public API + revalidate webhook), Projects, HR, Finance...