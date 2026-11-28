import { boolean, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { createdAt, updatedAt } from "./columns";
import { userRole } from "./enums";

/** Datos propios de cada cuenta. Las tablas de Better Auth no se tocan. */
export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  firstName: text("first_name"),
  lastName: text("last_name"),
  dniEncrypted: text("dni_encrypted"),
  dniHash: text("dni_hash"),
  whatsappE164: text("whatsapp_e164"),
  hideName: boolean("hide_name").notNull().default(false),
  role: userRole("role").notNull().default("user"),
  bannedAt: timestamp("banned_at", { withTimezone: true }),
  banReason: text("ban_reason"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}).enableRLS();
