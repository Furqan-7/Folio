/** The user as the API returns it from /auth/me (see apps/api/src/lib/auth.ts, publicUser). */
export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  username: string | null;
  avatarUrl: string | null;
  plan: "free" | "premium";
  role: "reader" | "admin";
  hasPassword: boolean;
  createdAt: string;
}
