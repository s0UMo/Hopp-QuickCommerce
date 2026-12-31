import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";
import { USER_ROLES } from "@hopp/shared";
import authRouter from "./routes/auth.js";
import catalogRouter from "./routes/catalog.js";
import paymentsRouter from "./routes/payments.js";
import walletRouter from "./routes/wallet.js";
import ordersRouter from "./routes/orders.js";
import warehouseRouter from "./routes/warehouse.js";
import deliveryRouter from "./routes/delivery.js";
import adminRouter from "./routes/admin.js";
import chatRouter from "./routes/chat.js";
import ticketsRouter from "./routes/tickets.js";
import { ensureTestModeHydrated } from "./services/testModeSimulator.js";

const app = express();
const port = Number(process.env.PORT) || 4000;
const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);
const isDev = process.env.NODE_ENV !== "production";

app.set("trust proxy", 1);

const extraOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = new Set<string>([
  frontendUrl,
  "http://localhost:3000",
  ...extraOrigins,
]);

app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: isDev
      ? true
      : (origin, callback) => {
          if (!origin) return callback(null, true);
          const clean = origin.replace(/\/+$/, "");
          if (
            allowedOrigins.has(clean) ||
            /^https:\/\/hopp(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(clean)
          ) {
            return callback(null, true);
          }
          return callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: (req) => (req.headers.authorization?.startsWith("Bearer ") ? 20 : 8),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many chat requests. Please wait a minute and retry." },
});

const paymentsLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many payment attempts. Please wait a minute and retry." },
});

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "hopp-api",
    roles: USER_ROLES,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/catalog", catalogRouter);
app.use("/api/payments", paymentsLimiter, paymentsRouter);
app.use("/api/wallet", paymentsLimiter, walletRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/warehouse", warehouseRouter);
app.use("/api/delivery", deliveryRouter);
app.use("/api/admin", adminRouter);
app.use("/api/tickets", ticketsRouter);
app.use("/api/chat", chatLimiter, chatRouter);

void ensureTestModeHydrated();

app.listen(port, "0.0.0.0", () => {
  console.log(`[hopp-api] listening on http://0.0.0.0:${port}`);
});
