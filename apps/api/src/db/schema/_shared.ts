import { text } from "drizzle-orm/sqlite-core";

// Column helpers that mirror Django's field conventions, so every table
// stays a faithful port of the Django models.

// UUIDField(primary_key=True, default=uuid.uuid4) — text PK, app-generated UUID.
export const uuidPk = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

// DateTimeField(auto_now_add=True) — set once on insert, ISO-8601 string.
// Name is parameterized so it also covers last_activity / allocated_at / etc.
export const createdAt = (name = "created_at") =>
  text(name)
    .notNull()
    .$defaultFn(() => new Date().toISOString());

// DateTimeField(auto_now=True) — set on insert and refreshed on every update.
export const updatedAt = (name = "updated_at") =>
  text(name)
    .notNull()
    .$defaultFn(() => new Date().toISOString())
    .$onUpdateFn(() => new Date().toISOString());
