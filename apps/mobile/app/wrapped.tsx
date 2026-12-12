import { router, Stack } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { BookShelf } from "@/components/BookRow";
import { Screen, Section } from "@/components/Screen";
import { Button, Caption, Card, ErrorNote, Heading, Loading, Pill, T } from "@/components/ui";
import { hoursAndMinutes } from "@/lib/limits";
import type { Wrapped } from "@/lib/social";
import { color, font } from "@/lib/theme";
import { useApi } from "@/lib/useApi";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card style={{ flexBasis: "47%", flexGrow: 1, gap: 4 }}>
      <Caption>{label}</Caption>
      <T style={{ fontSize: 20, fontFamily: font.medium }}>{value}</T>
      {note ? <Caption>{note}</Caption> : null}
    </Card>
  );
}

/** Minutes per month as twelve bars; the values are also in the accessibility label. */
function Months({ monthly }: { monthly: number[] }) {
  const max = Math.max(1, ...monthly);
  const [picked, setPicked] = useState<number | null>(null);
  const label = monthly.map((m, i) => `${MONTH_NAMES[i]} ${hoursAndMinutes(m)}`).join(", ");
  return (
    <View style={{ gap: 8 }}>
      <View accessible accessibilityLabel={`Minutes by month: ${label}`} style={{ flexDirection: "row", alignItems: "flex-end", height: 120, gap: 4 }}>
        {monthly.map((m, i) => (
          <Pressable key={i} onPress={() => setPicked(picked === i ? null : i)} style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}>
            <View
              style={{
                height: m > 0 ? Math.max(3, (m / max) * 120) : 1,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
                backgroundColor: m > 0 ? (picked === null || picked === i ? "#c4c4c4" : "#5a5a5a") : color.hairline,
              }}
            />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {MONTHS.map((m) => (
          <Caption key={m} style={{ flex: 1, textAlign: "center", fontSize: 9 }}>
            {m[0]}
          </Caption>
        ))}
      </View>
      <Caption>{picked === null ? "Tap a month to see its time." : `${MONTH_NAMES[picked]}: ${hoursAndMinutes(monthly[picked] ?? 0)}`}</Caption>
    </View>
  );
}

export default function WrappedScreen() {
  const years = useApi<{ years: number[]; current: number }>("/me/wrapped");
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => {
    if (years.data && year === null) setYear(years.data.years[0] ?? years.data.current);
  }, [years.data, year]);
  const { data, error } = useApi<Wrapped>(year ? `/me/wrapped/${year}` : null);

  async function share() {
    if (!data) return;
    const lines = [
      `My ${data.year} in books on Folio${data.complete ? "" : " so far"}:`,
      `${hoursAndMinutes(data.totals.minutes)} with books`,
      `${data.totals.booksFinished} ${data.totals.booksFinished === 1 ? "book" : "books"} finished`,
      `${data.longestStreak.days}-day longest streak`,
      data.topBooks[0] ? `Most time with: ${data.topBooks[0].title}` : null,
    ].filter(Boolean);
    await Share.share({ message: lines.join("\n") });
  }

  const yearList = years.data ? [...new Set([...(years.data.years.length ? years.data.years : [years.data.current])])] : [];
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: year ? `Your ${year}` : "Your year" }} />
      <ErrorNote message={years.error ?? error} />
      {yearList.length > 1 && (
        <Section>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {yearList.map((y) => (
              <Pill key={y} label={String(y)} active={y === year} onPress={() => setYear(y)} />
            ))}
          </View>
        </Section>
      )}
      {!data ? (
        error ? null : <Loading />
      ) : data.totals.minutes === 0 ? (
        <Section>
          <Heading title={`${data.year},`} sub="not started yet." />
          <T style={{ color: color.muted }}>There's no reading time for this year yet. Open a book and it starts counting.</T>
          <Button label="Find a book" onPress={() => router.push("/explore")} />
        </Section>
      ) : (
        <>
          <Section>
            <Heading title={`${data.year}${data.complete ? "," : " so far,"}`} sub="in books." />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Tile label="Time with books" value={hoursAndMinutes(data.totals.minutes)} note={`${hoursAndMinutes(data.totals.minutesRead)} reading · ${hoursAndMinutes(data.totals.minutesListened)} listening`} />
              <Tile label="Finished" value={String(data.totals.booksFinished)} note={data.goal ? `Goal: ${data.goal.target}` : undefined} />
              <Tile label="Days you read" value={String(data.totals.daysRead)} />
              <Tile label="Longest streak" value={`${data.longestStreak.days} ${data.longestStreak.days === 1 ? "day" : "days"}`} note={data.longestStreak.from && data.longestStreak.to ? `${data.longestStreak.from} to ${data.longestStreak.to}` : undefined} />
              <Tile label="Pages" value={Math.round(data.totals.pagesRead).toLocaleString("en-IN")} />
              <Tile label="Highlights" value={String(data.totals.highlights)} note={data.totals.reviews ? `${data.totals.reviews} ${data.totals.reviews === 1 ? "review" : "reviews"}` : undefined} />
            </View>
          </Section>
          <Section>
            <T style={{ fontFamily: font.medium, fontSize: 16 }}>Month by month</T>
            <Months monthly={data.monthly} />
          </Section>
          <Section>
            {data.bestMonth ? <T style={{ color: color.body }}>Your biggest month was {MONTH_NAMES[data.bestMonth - 1]}.</T> : null}
            {data.bestWeekday ? <T style={{ color: color.body }}>You read most on {data.bestWeekday}s.</T> : null}
            {data.timeOfDay ? (
              <T style={{ color: color.body }}>
                You read mostly {data.timeOfDay.label}: {data.timeOfDay.share}% of your time.
              </T>
            ) : null}
            {data.biggestDay ? (
              <T style={{ color: color.body }}>
                Your longest day was {data.biggestDay.date}: {hoursAndMinutes(data.biggestDay.minutes)}.
              </T>
            ) : null}
          </Section>
          {data.topBooks.length > 0 && (
            <Section pad={false}>
              <T style={{ fontFamily: font.medium, fontSize: 16, paddingHorizontal: 20 }}>Most time with</T>
              <BookShelf books={data.topBooks} />
            </Section>
          )}
          {(data.topAuthors.length > 0 || data.topGenres.length > 0) && (
            <Section>
              {data.topAuthors.length > 0 ? <T style={{ color: color.body }}>Top authors: {data.topAuthors.map((a) => a.name).join(", ")}</T> : null}
              {data.topGenres.length > 0 ? <T style={{ color: color.body }}>Top genres: {data.topGenres.map((g) => g.name).join(", ")}</T> : null}
            </Section>
          )}
          {data.savedLine && (
            <Section>
              <Card style={{ gap: 8 }}>
                <Caption>A line you saved</Caption>
                <T style={{ fontSize: 16, lineHeight: 24, color: color.white }}>“{data.savedLine.quote}”</T>
                <Caption>
                  {data.savedLine.bookTitle} · {data.savedLine.author}
                </Caption>
              </Card>
            </Section>
          )}
          {data.badges.length > 0 && (
            <Section>
              <Caption>Badges this year: {data.badges.map((b) => b.title).join(", ")}</Caption>
            </Section>
          )}
          <Section>
            <Button variant="secondary" label="Share" onPress={() => void share()} />
          </Section>
        </>
      )}
    </Screen>
  );
}
