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
  bio: string | null;
  isProfilePublic: boolean;
  favouriteGenreIds: number[];
  createdAt: string;
}

/** A reader as lists of people show them. */
export interface PersonCard {
  name: string;
  username: string | null;
  avatarUrl: string | null;
  bio?: string | null;
}

export interface SocialState {
  followers: number;
  following: number;
  youFollow: boolean;
  followsYou: boolean;
}
