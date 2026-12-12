import type { BookCard } from "../../../../lib/library";

export interface Wrapped {
  year: number;
  complete: boolean;
  name: string;
  totals: { minutes: number; minutesRead: number; minutesListened: number; pagesRead: number; daysRead: number; booksFinished: number; highlights: number; reviews: number; averageRating: number | null };
  longestStreak: { days: number; from: string | null; to: string | null };
  monthly: number[];
  bestMonth: number | null;
  bestWeekday: string | null;
  timeOfDay: { id: string; label: string; share: number } | null;
  biggestDay: { date: string; minutes: number } | null;
  topBooks: (BookCard & { minutes: number })[];
  topGenres: { name: string; slug: string; minutes: number }[];
  topAuthors: { name: string; slug: string; minutes: number }[];
  finished: (BookCard & { finishedAt: string })[];
  savedLine: { quote: string; bookTitle: string; author: string; bookId: string } | null;
  badges: { id: string; title: string }[];
  goal: { target: number; done: number } | null;
}
