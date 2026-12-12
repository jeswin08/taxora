export type AppConfig = {
  port: number;
  nodeEnv: string;
  mongodbUri: string;
  jwtSecret: string;
  jwtAlgorithm: "HS256";
  accessTokenMinutes: number;
  refreshTokenDays: number;
  corsOrigins: string[];
  superAdminEmail: string;
  superAdminPassword: string;
};

function positiveNumber(name: string, value: string | undefined, fallback: number) {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed <= 0) throw new Error(`${name} must be a positive integer`);
  return parsed;
}

export function getConfig(): AppConfig {
  const algorithm = process.env.JWT_ALGORITHM || "HS256";
  if (algorithm !== "HS256") throw new Error("JWT_ALGORITHM must be HS256");
  return {
    port: positiveNumber("PORT", process.env.PORT, 8000),
    nodeEnv: process.env.NODE_ENV || "development",
    mongodbUri: process.env.MONGODB_URI?.trim() || "",
    jwtSecret: process.env.JWT_SECRET || "",
    jwtAlgorithm: "HS256",
    accessTokenMinutes: positiveNumber("ACCESS_TOKEN_MINUTES", process.env.ACCESS_TOKEN_MINUTES, 30),
    refreshTokenDays: positiveNumber("REFRESH_TOKEN_DAYS", process.env.REFRESH_TOKEN_DAYS, 7),
    corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000").split(",").map(origin => origin.trim()).filter(Boolean),
    superAdminEmail: process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase() || "",
    superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || "",
  };
}

export function assertServerConfig(config: AppConfig) {
  if (!config.mongodbUri) throw new Error("MONGODB_URI is not configured. Set it in backend/.env before starting the API.");
  if (config.jwtSecret.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters before starting the API.");
}
