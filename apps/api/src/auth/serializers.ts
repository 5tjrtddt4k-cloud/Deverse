import type { users } from "../db/schema";

type UserRow = typeof users.$inferSelect;

// Mirrors apps/users/serializers.py UserSerializer:
// fields = ['id', 'email', 'full_name', 'avatar_url', 'preferences',
//           'created_at', 'updated_at']
export function serializeUser(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    avatar_url: user.avatar_url,
    preferences: user.preferences,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}
