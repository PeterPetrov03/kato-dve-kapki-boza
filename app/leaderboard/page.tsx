import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const { data: rows } = await supabase.from("leaderboard").select("*").order("total_score", { ascending: false });

  return (
    <main className="container">
      <nav className="nav"><Link href="/" className="logo">← Начало</Link></nav>
      <div className="card">
        <h2>Класация</h2>
        {!rows?.length ? <p className="muted">Класацията още е празна или скрита.</p> : (
          <table className="table">
            <thead><tr><th>#</th><th>Отбор</th><th>Изпълнение</th><th>Общо</th></tr></thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.team_id}>
                  <td>{index + 1}</td>
                  <td>{row.team_name}</td>
                  <td>{row.performance_title}</td>
                  <td>{Number(row.total_score).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
