import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { data: rows } = await supabase
    .from("leaderboard")
    .select("*")
    .order("total_score", { ascending: false });

  return (
    <main className="container">
      <nav className="nav">
        <Link href="/" className="logo">
          ← Начало
        </Link>
      </nav>

      <div className="card">
        <h2>Класация</h2>

        {!rows?.length ? (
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
    </main>
  );
}
