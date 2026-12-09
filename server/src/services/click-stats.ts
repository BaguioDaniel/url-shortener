import { Knex } from "knex";
import { ClickSource } from "../lib/click-source";

/** Analytics for one link, aggregated from the url_clicks log (the four queries run in parallel). */
export async function getClickStats(db: Knex, shortUrlId: string) {
  const clicks = () => db("url_clicks").where({ shortUrlId });

  const [daily, referrers, recent, sources] = await Promise.all([
    clicks()
      .andWhere("clickedAt", ">=", db.raw("NOW() - INTERVAL '30 days'"))
      .select(db.raw(`to_char(date_trunc('day', "clickedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day`))
      .count<{ day: string; count: string }[]>("* as count")
      .groupBy("day")
      .orderBy("day"),
    clicks()
      .select(db.raw(`COALESCE(NULLIF("referrer", ''), 'Direct') AS referrer`))
      .count<{ referrer: string; count: string }[]>("* as count")
      .groupBy(1)
      .orderBy("count", "desc")
      .limit(5),
    clicks().orderBy("clickedAt", "desc").limit(10).select("clickedAt", "referrer", "userAgent", "source"),
    clicks()
      .select("source")
      .count<{ source: ClickSource; count: string }[]>("* as count")
      .groupBy("source"),
  ]);

  const bySource: Record<ClickSource, number> = { link: 0, qr: 0 };
  for (const s of sources) bySource[s.source] = Number(s.count);

  return {
    dailyClicks: daily.map((d) => ({ day: d.day, count: Number(d.count) })),
    topReferrers: referrers.map((r) => ({ referrer: r.referrer, count: Number(r.count) })),
    recentClicks: recent,
    bySource,
  };
}
