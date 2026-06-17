import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

export default async function PerformersPage() {
  const { data: teams } = await supabase.from("teams").select("*").order("created_at", { ascending: true });

  return (
    <main className="container">
      <nav className="nav"><Link href="/" className="logo">← Начало</Link></nav>
      <div className="card">
        <h2>Записани изпълнители</h2>
        {!teams?.length ? <p className="muted">Още няма записани отбори.</p> : (
          <div className="grid two">
            {teams.map((team) => (
              <div className="card" key={team.id}>
                <span className="badge">{team.team_type}</span>
                <h3>{team.team_name}</h3>
                <p className="muted">{team.performance_title}</p>
                {team.performance_original_artist && <p className="muted">Оригинал: {team.performance_original_artist}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
