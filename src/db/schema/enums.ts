import { pgEnum } from "drizzle-orm/pg-core";

export const localityStatus = pgEnum("locality_status", ["inactive", "active"]);

export const userRole = pgEnum("user_role", ["user", "admin"]);

export const tokenAction = pgEnum("token_action", [
  "rented_yes",
  "rented_no",
  "resume_draft",
  "unsubscribe_alert",
]);
