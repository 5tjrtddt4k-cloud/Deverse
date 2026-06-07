// REST/SSE base for the api. Defaults to local dev so `bun run dev` works with
// zero config; override via NEXT_PUBLIC_API_URL (see apps/web/.env.example).
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080';
