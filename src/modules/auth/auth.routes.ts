import { Router } from "express";
import { authenticate } from "../../middlewares/auth";
import { loginLimiter } from "../../middlewares/rate-limiter";
import { validate } from "../../middlewares/validate";
import * as authController from "./auth.controller";
import { loginSchema } from "./auth.validation";

export const authRoutes = Router();

authRoutes.post("/login", loginLimiter, validate({ body: loginSchema }), authController.login);
authRoutes.post("/refresh", authController.refresh);
authRoutes.post("/logout", authController.logout);
authRoutes.get("/me", authenticate, authController.me);