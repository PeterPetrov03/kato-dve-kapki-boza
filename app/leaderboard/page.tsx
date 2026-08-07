import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

type RoundTwoRow = {
  team_id: string;
  team_name: string;
  image_url: string | null;
  selected_song_title: string | null;
  selected_song_artist: string | null;
  performance_order: number | null;
  total_score: number | null;
  final_place: number | null;
};

export default async function LeaderboardPage() {
  const [roundOneResult, roundTwoResult] = await Promise.all([
    supabase
      .from("leaderboard")
      .select("*")
      .order("total_score", { ascending: false }),
    supabase.from("round_two_finalists_public").select("*"),
  ]);

  const rows = roundOneResult.data || [];
  const roundTwoRows = (roundTwoResult.data || []) as RoundTwoRow[];
  const roundTwoFinished =
    roundTwoRows.length > 0 && roundTwoRows.every((row) => row.final_place !== null);

  const visibleRoundTwoRows = [...roundTwoRows].sort((a, b) => {
    if (roundTwoFinished) {
      return Number(a.final_place || 99) - Number(b.final_place || 99);
    }

    return Number(a.performance_order || 99) - Number(b.performance_order || 99);
  });

  return (
    <main className="container leaderboard-page-shell">
      <nav className="nav">
        <Link href="/" className="logo">
          ← Начало
        </Link>
      </nav>

      <div className="card">
        <div className="full-ranking-heading">
          <div>
            <p>ПЪРВИ КРЪГ</p>
            <h2>Класация · Рунд 1</h2>
          </div>
          <span>Тази класация остава като история от първия кръг.</span>
        </div>

        {!rows.length ? (
          <p className="muted">Класацията още е празна или скрита.</p>
        ) : (
          <div className="full-leaderboard-list">
            {rows.map((row, index) => (
              <div className="full-leaderboard-row" key={row.team_id}>
                <div className="place">{index + 1}</div>

                <div className="leaderboard-avatar leaderboard-avatar-large">
                  {row.image_url ? (
                    <img src={row.image_url} alt={row.team_name} />
                  ) : (
                    <span>{row.team_name.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>

                <div className="full-leaderboard-info">
                  <strong>{row.team_name}</strong>
                  <p>{row.performance_title}</p>
                </div>

                <div className="score">{Number(row.total_score).toFixed(2)} т.</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {visibleRoundTwoRows.length > 0 && (
        <div className="card round-two-full-card">
          <div className="full-ranking-heading">
            <div>
              <p>🏆 ФИНАЛ</p>
              <h2>{roundTwoFinished ? "Крайно класиране · Рунд 2" : "Финалисти · Рунд 2"}</h2>
            </div>
            <span>
              {roundTwoFinished
                ? "Само резултатите от Рунд 2 определят крайното класиране."
                : "Резултатите са скрити до финалното разкриване."}
            </span>
          </div>

          <div className="full-leaderboard-list">
            {visibleRoundTwoRows.map((row, index) => (
              <div
                className={`full-leaderboard-row round-two-finalist-row ${
                  roundTwoFinished && row.final_place === 1 ? "is-winner" : ""
                }`}
                key={row.team_id}
              >
                <div className="place">
                  {roundTwoFinished ? row.final_place : row.performance_order || index + 1}
                </div>

                <div className="leaderboard-avatar leaderboard-avatar-large">
                  {row.image_url ? (
                    <img src={row.image_url} alt={row.team_name} />
                  ) : (
                    <span>{row.team_name.slice(0, 1).toUpperCase()}</span>
                  )}
                </div>

                <div className="full-leaderboard-info">
                  <strong>
                    {roundTwoFinished && row.final_place === 1 ? "🏆 " : ""}
                    {row.team_name}
                  </strong>
                  <p>
                    {row.selected_song_title || "Финална песен"}
                    {row.selected_song_artist ? ` · ${row.selected_song_artist}` : ""}
                  </p>
                </div>

                <div className="score">
                  {roundTwoFinished && row.total_score !== null
                    ? `${Number(row.total_score).toFixed(2)} т.`
                    : "Скрит"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
