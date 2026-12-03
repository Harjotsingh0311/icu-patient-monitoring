import { Router } from "express";
import rateLimit from "express-rate-limit";
import { currentUser, listActiveUsers, listStaffDirectory, login, logout, registerUser } from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireRole } from "../middleware/requireRole.js";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_request, response) =>
    response.status(429).json({
      error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again later." },
    }),
});

router.post("/login", loginLimiter, login);
router.post("/register", authenticate, requireRole("admin"), registerUser);
router.get("/users", authenticate, requireRole("admin"), listActiveUsers);
router.get("/staff-directory", authenticate, requireRole("admin", "doctor", "nurse"), listStaffDirectory);
router.get("/me", authenticate, currentUser);
router.post("/logout", authenticate, logout);

export default router;
