import "server-only";
import { randomInt } from "node:crypto";
import { ObjectId } from "mongodb";
import type { LoginInput, SignupInput, UpdateProfileInput } from "@/lib/contracts";
import { hashPassword, verifyPassword } from "@/server/auth";
import { collections, isDuplicateKeyError } from "@/server/db";
import { ApiError } from "@/server/errors";
import type { UserDoc } from "@/server/types";

/** Avatar palette: mid-saturation colours that read on both light and dark backgrounds. */
export const AVATAR_COLORS = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#84cc16",
  "#10b981",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#8b5cf6",
  "#d946ef",
  "#ec4899",
] as const;

export function randomAvatarColor(): string {
  return AVATAR_COLORS[randomInt(AVATAR_COLORS.length)] ?? AVATAR_COLORS[0];
}

export async function signup(input: SignupInput): Promise<UserDoc> {
  const { users } = await collections();
  const doc: UserDoc = {
    _id: new ObjectId(),
    username: input.username.toLowerCase(),
    displayName: input.displayName,
    passwordHash: await hashPassword(input.password),
    upiId: null,
    avatarColor: randomAvatarColor(),
    isDemo: false,
    createdAt: new Date(),
  };
  try {
    await users.insertOne(doc);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new ApiError("CONFLICT", "That username is taken. Try another one.", {
        fieldErrors: { username: ["That username is taken"] },
      });
    }
    throw err;
  }
  return doc;
}

/** Same error for unknown user and wrong password, with equalised timing. */
export async function login(input: LoginInput): Promise<UserDoc> {
  const { users } = await collections();
  const user = await users.findOne({ username: input.username.toLowerCase() });
  const ok = await verifyPassword(input.password, user?.passwordHash ?? null);
  if (!user || !ok) throw new ApiError("UNAUTHENTICATED", "Wrong username or password.");
  return user;
}

export async function updateProfile(user: UserDoc, input: UpdateProfileInput): Promise<UserDoc> {
  const { users } = await collections();
  const $set: Partial<UserDoc> = {};
  if (input.displayName !== undefined) $set.displayName = input.displayName;
  if (input.upiId !== undefined) $set.upiId = input.upiId;
  if (Object.keys($set).length === 0) return user;
  const updated = await users.findOneAndUpdate({ _id: user._id }, { $set }, { returnDocument: "after" });
  if (!updated) throw new ApiError("UNAUTHENTICATED", "Please log in to continue.");
  return updated;
}
