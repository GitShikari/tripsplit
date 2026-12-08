import "server-only";
import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import type { Category, ParticipantInput, SplitType } from "@/lib/contracts";
import { buildSummary, computeSplits, formatMinor } from "@/lib/domain";
import { hashPassword } from "@/server/auth";
import { collections } from "@/server/db";
import { addDays, todayInTimeZone } from "@/server/dates";
import { toExpenseDTO } from "@/server/dto";
import { ApiError } from "@/server/errors";
import { insertTripWithUniqueCode } from "@/server/services/join";
import { newStop } from "@/server/services/trips";
import type { ActivityDoc, ExpenseDoc, MembershipDoc, PaymentDoc, StopDoc, TripDoc, UserDoc } from "@/server/types";

export const PERSONA_KEYS = ["aman", "riya", "karan", "neha"] as const;
export type PersonaKey = (typeof PERSONA_KEYS)[number];
export type PersonaUsers = Record<PersonaKey, UserDoc>;

export const DEMO_PERSONAS: Record<PersonaKey, { displayName: string; avatarColor: string; upiId: string }> = {
  aman: { displayName: "Aman", avatarColor: "#3b82f6", upiId: "aman@okaxis" },
  riya: { displayName: "Riya", avatarColor: "#ec4899", upiId: "riya@okhdfc" },
  karan: { displayName: "Karan", avatarColor: "#10b981", upiId: "karan@oksbi" },
  neha: { displayName: "Neha", avatarColor: "#f59e0b", upiId: "neha@okicici" },
};

const TZ = "Asia/Kolkata";
const IST_OFFSET_MIN = 330;

/** Instant for a wall-clock time in India ("2026-12-02", "20:15"). */
function istInstant(date: string, hhmm: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0) - IST_OFFSET_MIN * 60_000);
}

function minutesBetween(a: string, b: string): number {
  const [da = "", ta = ""] = a.split("T");
  const [db = "", tb = ""] = b.split("T");
  return Math.round((istInstant(db, tb).getTime() - istInstant(da, ta).getTime()) / 60_000);
}


/**
 * Inserts the PDF's Rajasthan sample trip for four existing users. Dates are
 * relative to today (Day 1 = today − 5, Day 6 = today) so it always looks current.
 * Shared by the demo sandbox and `npm run seed`.
 */
export async function createSampleTrip(users: PersonaUsers, opts: { isDemo: boolean; now?: Date }): Promise<TripDoc> {
  const now = opts.now ?? new Date();
  const today = todayInTimeZone(TZ, now);
  const day = (n: number) => addDays(today, n - 6); // day(1) … day(6) = today
  const clamp = (d: Date, minutesAgo: number) =>
    d.getTime() < now.getTime() - minutesAgo * 60_000 ? d : new Date(now.getTime() - minutesAgo * 60_000);
  const { aman, riya, karan, neha } = users;

  const stop = (s: Partial<StopDoc> & { name: string }): StopDoc => {
    const base = newStop(s);
    if (base.arrivalAt && base.departureAt) base.stayMinutes = minutesBetween(base.arrivalAt, base.departureAt);
    return base;
  };
  const delhi = stop({
    name: "Delhi",
    lat: 28.6139,
    lng: 77.209,
    departureAt: `${day(1)}T06:00`,
    notes: "Shatabdi Express from New Delhi station, coach C3. Meet at gate 1 by 5:30.",
    modeToNext: "train",
  });
  const jaipur = stop({
    name: "Jaipur",
    lat: 26.9124,
    lng: 75.7873,
    arrivalAt: `${day(1)}T10:45`,
    departureAt: `${day(3)}T08:30`,
    notes: "Haveli stay near Hawa Mahal. Amber Fort, City Palace and Johari Bazaar.",
    modeToNext: "car",
  });
  const ajmer = stop({
    name: "Ajmer",
    lat: 26.4499,
    lng: 74.6399,
    arrivalAt: `${day(3)}T11:00`,
    departureAt: `${day(4)}T08:00`,
    notes: "Ajmer Sharif Dargah in the afternoon, evening walk by Ana Sagar lake.",
    modeToNext: "bus",
  });
  const pushkar = stop({
    name: "Pushkar",
    lat: 26.4897,
    lng: 74.5511,
    arrivalAt: `${day(4)}T09:00`,
    departureAt: `${day(5)}T13:00`,
    notes: "Neha joins here. Brahma temple, the ghats, and a camel safari at sunset.",
    modeToNext: "car",
  });
  const udaipur = stop({
    name: "Udaipur",
    lat: 24.5854,
    lng: 73.7125,
    arrivalAt: `${day(5)}T19:30`,
    notes: "City of lakes: boat ride on Lake Pichola, City Palace, Bagore ki Haveli show.",
    modeToNext: "car",
  });

  // Planned ten days before departure.
  const createdAt = new Date(istInstant(day(1), "21:00").getTime() - 10 * 86_400_000);
  const trip = await insertTripWithUniqueCode({
    _id: new ObjectId(),
    name: "Rajasthan Road Trip",
    startDate: day(1),
    endDate: day(6),
    baseCurrency: "INR",
    timezone: TZ,
    status: "active",
    closedAt: null,
    closedBy: null,
    stops: [delhi, jaipur, ajmer, pushkar, udaipur],
    routeVersion: 7,
    rev: 42,
    isDemo: opts.isDemo,
    createdBy: aman._id,
    createdAt,
    updatedAt: now,
  });

  const { memberships, expenses, activity, payments } = await collections();
  const member = (u: UserDoc, role: "admin" | "member", joinedAt: Date, effectiveFrom: string): MembershipDoc => ({
    _id: new ObjectId(),
    tripId: trip._id,
    userId: u._id,
    role,
    joinedAt,
    effectiveFrom,
    effectiveTo: null,
    createdAt: joinedAt,
  });
  const nehaJoinedAt = clamp(istInstant(day(4), "09:40"), 5);
  const friendsJoinedAt = new Date(createdAt.getTime() + 86_400_000);
  await memberships.insertMany([
    member(aman, "admin", createdAt, day(1)),
    member(riya, "member", friendsJoinedAt, day(1)),
    member(karan, "member", new Date(friendsJoinedAt.getTime() + 3_600_000), day(1)),
    member(neha, "member", nehaJoinedAt, day(4)),
  ]);

  type Seed = {
    title: string;
    amountMinor: number;
    category: Category;
    day: number;
    time: string;
    paidBy: UserDoc;
    splitType: SplitType;
    participants: [UserDoc, number?][];
    isFixed?: boolean;
    notes?: string;
    stop: StopDoc;
  };
  const AR_K: [UserDoc][] = [[aman], [riya], [karan]];
  const ALL: [UserDoc][] = [[aman], [riya], [karan], [neha]];
  const seeds: Seed[] = [
    { title: "Jaipur hotel (2 nights)", amountMinor: 900_000, category: "stay", day: 1, time: "11:30", paidBy: aman, splitType: "equal", participants: AR_K, isFixed: true, notes: "Booked in advance, two rooms.", stop: jaipur },
    { title: "Shatabdi tickets Delhi → Jaipur", amountMinor: 243_500, category: "transport", day: 1, time: "06:10", paidBy: karan, splitType: "equal", participants: AR_K, isFixed: true, notes: "Includes tatkal charges.", stop: delhi },
    { title: "Dinner in Jaipur", amountMinor: 240_000, category: "food", day: 2, time: "21:15", paidBy: riya, splitType: "equal", participants: AR_K, stop: jaipur },
    { title: "Amber Fort tickets + guide", amountMinor: 180_000, category: "activities", day: 2, time: "10:00", paidBy: aman, splitType: "equal", participants: AR_K, stop: jaipur },
    { title: "Johari Bazaar shopping", amountMinor: 320_000, category: "shopping", day: 2, time: "17:40", paidBy: riya, splitType: "exact", participants: [[riya, 200_000], [karan, 120_000]], notes: "Block-print kurtas for Riya and Karan.", stop: jaipur },
    { title: "Cab Jaipur → Ajmer", amountMinor: 360_000, category: "transport", day: 3, time: "08:20", paidBy: karan, splitType: "equal", participants: AR_K, stop: jaipur },
    { title: "Lunch near Ajmer Sharif", amountMinor: 90_000, category: "food", day: 3, time: "13:30", paidBy: aman, splitType: "percent", participants: [[aman, 40], [riya, 30], [karan, 30]], notes: "Aman had the extra thali.", stop: ajmer },
    { title: "Bus Ajmer → Pushkar", amountMinor: 45_000, category: "transport", day: 4, time: "07:50", paidBy: riya, splitType: "equal", participants: AR_K, stop: ajmer },
    { title: "Scooter rental", amountMinor: 120_000, category: "transport", day: 4, time: "10:15", paidBy: karan, splitType: "equal", participants: ALL, stop: pushkar },
    { title: "Pushkar guesthouse", amountMinor: 480_000, category: "stay", day: 4, time: "12:00", paidBy: neha, splitType: "shares", participants: [[aman, 1], [riya, 1], [karan, 1], [neha, 2]], notes: "Neha took the single room, so she has 2 shares.", stop: pushkar },
    { title: "Sunset camel safari", amountMinor: 200_000, category: "activities", day: 4, time: "17:30", paidBy: neha, splitType: "equal", participants: ALL, stop: pushkar },
    { title: "Café lunch by the ghats", amountMinor: 134_750, category: "food", day: 5, time: "12:15", paidBy: aman, splitType: "equal", participants: ALL, stop: pushkar },
    { title: "Cab Pushkar → Udaipur", amountMinor: 420_000, category: "transport", day: 5, time: "13:05", paidBy: riya, splitType: "equal", participants: ALL, stop: pushkar },
    { title: "Lake Pichola boat ride", amountMinor: 160_000, category: "activities", day: 6, time: "09:30", paidBy: karan, splitType: "equal", participants: ALL, stop: udaipur },
    { title: "Pharmacy: sunscreen + ORS", amountMinor: 42_000, category: "other", day: 6, time: "08:45", paidBy: neha, splitType: "equal", participants: ALL, stop: udaipur },
  ];

  const expenseDocs: ExpenseDoc[] = seeds.map((s, i) => {
    const participants: ParticipantInput[] = s.participants.map(([u, value]) =>
      value === undefined ? { userId: u._id.toHexString() } : { userId: u._id.toHexString(), value },
    );
    const splits = computeSplits({ amountMinor: s.amountMinor, splitType: s.splitType, participants, currency: "INR" });
    const at = clamp(istInstant(day(s.day), s.time), seeds.length - i);
    return {
      _id: new ObjectId(),
      tripId: trip._id,
      title: s.title,
      amountMinor: s.amountMinor,
      category: s.category,
      date: day(s.day),
      paidBy: s.paidBy._id,
      splitType: s.splitType,
      splits: splits.map((x) => ({ userId: new ObjectId(x.userId), amountMinor: x.amountMinor, value: x.value })),
      isFixed: s.isFixed ?? false,
      notes: s.notes ?? "",
      stopId: s.stop.id,
      overrideUserIds: [],
      createdBy: s.paidBy._id,
      updatedBy: s.paidBy._id,
      version: 1,
      createdAt: at,
      updatedAt: at,
    };
  });
  await expenses.insertMany(expenseDocs);

  const inr = (m: number) => formatMinor(m, "INR");
  const log = (u: UserDoc, type: string, message: string, at: Date): ActivityDoc => ({
    _id: new ObjectId(),
    tripId: trip._id,
    actorId: u._id,
    actorName: u.displayName,
    type,
    message,
    createdAt: at,
  });
  const expAt = (i: number) => expenseDocs[i]?.createdAt ?? now;

  // One payment to Aman awaiting his confirmation, so the visitor (who starts as Aman) sees the
  // notification bell light up. Its amount is whatever the plan says that person owes him; being
  // pending, it doesn't change any balance.
  const plan = buildSummary({
    currency: "INR",
    memberIds: [aman, riya, karan, neha].map((u) => u._id.toHexString()),
    expenses: expenseDocs.map((e) => toExpenseDTO(e)),
    payments: [],
  }).settlementPlan;
  const debtor = [karan, riya, neha].find((u) =>
    plan.some((t) => t.fromUserId === u._id.toHexString() && t.toUserId === aman._id.toHexString()),
  );
  const owed = plan.find((t) => t.fromUserId === debtor?._id.toHexString() && t.toUserId === aman._id.toHexString());
  const pendingLogs: ActivityDoc[] = [];
  if (debtor && owed) {
    const at = new Date(now.getTime() - 2 * 3_600_000);
    const pending: PaymentDoc = {
      _id: new ObjectId(),
      tripId: trip._id,
      fromUserId: debtor._id,
      toUserId: aman._id,
      amountMinor: owed.amountMinor,
      method: "upi",
      note: "",
      date: today,
      createdBy: debtor._id,
      createdAt: at,
      status: "pending",
      confirmedAt: null,
      confirmedBy: null,
    };
    await payments.insertOne(pending);
    pendingLogs.push(
      log(debtor, "payment.created", `${debtor.displayName} marked ${inr(owed.amountMinor)} as paid to ${aman.displayName} (awaiting confirmation)`, at),
    );
  }

  await activity.insertMany([
    log(aman, "trip.created", `${aman.displayName} created the trip "Rajasthan Road Trip"`, createdAt),
    log(aman, "stop.added", `${aman.displayName} added a stop: Ajmer`, new Date(createdAt.getTime() + 600_000)),
    log(aman, "stop.added", `${aman.displayName} added a stop: Pushkar`, new Date(createdAt.getTime() + 900_000)),
    log(riya, "member.joined", `${riya.displayName} joined the trip`, friendsJoinedAt),
    log(karan, "member.joined", `${karan.displayName} joined the trip`, new Date(friendsJoinedAt.getTime() + 3_600_000)),
    log(aman, "expense.created", `${aman.displayName} added "Jaipur hotel (2 nights)" (${inr(900_000)})`, expAt(0)),
    log(riya, "expense.created", `${riya.displayName} added "Dinner in Jaipur" (${inr(240_000)})`, expAt(2)),
    log(aman, "stop.mode", `${aman.displayName} changed Jaipur → Ajmer to cab`, clamp(istInstant(day(2), "22:30"), 20)),
    log(neha, "member.joined", `${neha.displayName} joined the trip`, nehaJoinedAt),
    log(karan, "expense.created", `${karan.displayName} added "Scooter rental" (${inr(120_000)})`, expAt(8)),
    log(neha, "expense.created", `${neha.displayName} added "Pushkar guesthouse" (${inr(480_000)})`, expAt(9)),
    log(karan, "expense.created", `${karan.displayName} added "Lake Pichola boat ride" (${inr(160_000)})`, expAt(13)),
    ...pendingLogs,
  ]);

  return trip;
}

const DEMO_PASSWORD_HASH = "$2b$11$mnWKv0vyEMMqqu5iOp0hbuYmLFxS5cPbYRngLq6crx/Mt0H5Du1ia";

/** Four throw-away users sharing a demoGroup, plus their own copy of the sample trip. */
export async function createDemoSandbox(): Promise<{ trip: TripDoc; users: PersonaUsers }> {
  const { users } = await collections();
  const demoGroup = randomBytes(9).toString("base64url");
  const suffix = randomBytes(4).toString("hex").slice(0, 6);
  // Sandbox accounts are only ever entered through the demo session cookie, so they share a
  // fixed hash of a random password that was discarded when this line was written. Hashing per
  // request would add several hundred milliseconds of CPU to the "Try the live demo" button.
  const passwordHash = DEMO_PASSWORD_HASH;
  const now = new Date();
  const docs = Object.fromEntries(
    PERSONA_KEYS.map((key): [PersonaKey, UserDoc] => [
      key,
      {
        _id: new ObjectId(),
        username: `${key}_${suffix}`,
        displayName: DEMO_PERSONAS[key].displayName,
        passwordHash,
        upiId: DEMO_PERSONAS[key].upiId,
        avatarColor: DEMO_PERSONAS[key].avatarColor,
        isDemo: true,
        demoGroup,
        createdAt: now,
      },
    ]),
  ) as PersonaUsers;
  await users.insertMany(PERSONA_KEYS.map((k) => docs[k]));
  const trip = await createSampleTrip(docs, { isDemo: true, now });
  return { trip, users: docs };
}

/** Persona switching is limited to demo accounts in the caller's own sandbox. */
export async function resolveDemoSwitch(current: UserDoc, targetUserId: ObjectId): Promise<UserDoc> {
  if (!current.isDemo || !current.demoGroup) {
    throw new ApiError("FORBIDDEN", "Switching people is only available in the demo.");
  }
  const { users } = await collections();
  const target = await users.findOne({ _id: targetUserId });
  if (!target || !target.isDemo || target.demoGroup !== current.demoGroup) {
    throw new ApiError("FORBIDDEN", "You can only switch between people in your own demo trip.");
  }
  return target;
}

/** For `npm run seed`: real accounts (not sandbox), so the trip persists and anyone with the password can log in. */
export async function ensureSeedUsers(password: string | null): Promise<{ users: PersonaUsers; created: string[] }> {
  const { users } = await collections();
  const usernames: Record<PersonaKey, string> = { aman: "demo", riya: "demo_riya", karan: "demo_karan", neha: "demo_neha" };
  const out: Partial<PersonaUsers> = {};
  const created: string[] = [];
  const hash = password ? await hashPassword(password) : null;
  for (const key of PERSONA_KEYS) {
    const username = usernames[key];
    const existing = await users.findOne({ username });
    if (existing) {
      if (hash) await users.updateOne({ _id: existing._id }, { $set: { passwordHash: hash } });
      out[key] = existing;
      continue;
    }
    if (!hash) throw new Error("A password is required to create seed users");
    const doc: UserDoc = {
      _id: new ObjectId(),
      username,
      displayName: DEMO_PERSONAS[key].displayName,
      passwordHash: hash,
      upiId: DEMO_PERSONAS[key].upiId,
      avatarColor: DEMO_PERSONAS[key].avatarColor,
      isDemo: false,
      createdAt: new Date(),
    };
    await users.insertOne(doc);
    out[key] = doc;
    created.push(username);
  }
  return { users: out as PersonaUsers, created };
}
