import { User, RefreshToken, type Role, publicRoles } from "../models/index.js";
import { ApiError } from "../utils/errors.js";
import { hashPassword, isLegacyPasswordHash, verifyPassword } from "../utils/password.js";
import { createAccessToken, createRefreshToken, hashRefreshToken } from "../utils/tokens.js";
import { writeAudit } from "./audit.js";

export function userPayload(user: {
  _id: string;
  email: string;
  full_name: string;
  role: Role;
  is_active: boolean;
}) {
  return { id: user._id.toString(), email: user.email, full_name: user.full_name, role: user.role, is_active: user.is_active };
}

function tokenPair(userId: string, role: string) {
  const accessToken = createAccessToken(userId, role);
  const refresh = createRefreshToken();
  return {
    response: { access_token: accessToken, refresh_token: refresh.token, token_type: "bearer" as const },
    refreshRecord: { user_id: userId, token_hash: refresh.tokenHash, expires_at: refresh.expiresAt },
  };
}

export async function registerUser(
  input: { full_name: string; email: string; password: string; role?: string },
  requestId?: string,
) {
  const email = input.email.toLowerCase();
  if (await User.exists({ email })) throw new ApiError(409, "An account with this email already exists");
  if (input.role === "Admin" || input.role === "Super Admin") {
    throw new ApiError(403, "Elevated roles cannot be self-assigned");
  }
  const role: Role = publicRoles.includes(input.role as Role) ? input.role as Role : "Property Owner";
  const user = await User.create({
    email,
    full_name: input.full_name.trim(),
    password_hash: await hashPassword(input.password),
    role,
  });
  await writeAudit(user._id, "auth.register", `user:${user._id}`, requestId);
  return userPayload(user);
}

export async function loginUser(input: { email: string; password: string }, requestId?: string) {
  const user = await User.findOne({ email: input.email.toLowerCase() });
  if (!user || !(await verifyPassword(input.password, user.password_hash))) {
    throw new ApiError(401, "Invalid email or password");
  }
  if (!user.is_active) throw new ApiError(403, "This account is inactive");

  if (isLegacyPasswordHash(user.password_hash)) {
    user.password_hash = await hashPassword(input.password);
    await user.save();
  }

  const pair = tokenPair(user._id, user.role);
  await RefreshToken.create(pair.refreshRecord);
  await writeAudit(user._id, "auth.login", `user:${user._id}`, requestId);
  return pair.response;
}

export async function refreshUserToken(refreshToken: string, requestId?: string) {
  const record = await RefreshToken.findOneAndUpdate(
    { token_hash: hashRefreshToken(refreshToken), revoked: false, expires_at: { $gt: new Date() } },
    { $set: { revoked: true } },
    { new: true },
  );
  if (!record) throw new ApiError(401, "Refresh token is invalid or expired");
  const user = await User.findById(record.user_id);
  if (!user || !user.is_active) throw new ApiError(401, "Account is unavailable");

  const pair = tokenPair(user._id, user.role);
  await RefreshToken.create(pair.refreshRecord);
  await writeAudit(user._id, "auth.refresh", `user:${user._id}`, requestId);
  return pair.response;
}

export async function logoutUser(userId: string, refreshToken: string, requestId?: string) {
  const tokenHash = hashRefreshToken(refreshToken);
  await RefreshToken.updateOne({ token_hash: tokenHash, user_id: userId }, { $set: { revoked: true } });
  await writeAudit(userId, "auth.logout", `user:${userId}`, requestId);
  return { success: true };
}

export async function createConfiguredSuperAdmin(email: string, password: string) {
  if (!email && !password) return;
  if (!email || !password) throw new Error("SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must both be configured to create a Super Admin.");
  if (await User.exists({ email: email.toLowerCase() })) return;
  await User.create({
    email: email.toLowerCase(),
    full_name: "Super Administrator",
    password_hash: await hashPassword(password),
    role: "Super Admin",
  });
}

