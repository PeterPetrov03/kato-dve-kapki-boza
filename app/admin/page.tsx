import Link from "next/link";
import { supabase } from "../../lib/supabaseClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [{ data: teams }, { data: voters }, { data: votes }, { data: leaderboard }] = await Promise.all([
    supabase.from("teams").select("*"),
    supabase.from("voters").select("*"),
    supabase.from("votes").select("*"),
    supabase.from("leaderboard").select("*").order("total_score", { ascending: false })
  ]);

  return (
    <main className="container">
      <nav className="nav"><Link href="/" className="logo">← Начало</Link></nav>
      <div className="grid two">
        <div className="card"><h2>Отбори</h2><p className="muted">{teams?.length || 0} записани</p></div>
        <div className="card"><h2>Гласуващи</h2><p className="muted">{voters?.length || 0} записани</p></div>
        <div className="card"><h2>Гласове</h2><p className="muted">{votes?.length || 0} подадени</p></div>
        <div className="card"><h2>Контрол</h2><p className="muted">Тук после ще добавим отваряне/затваряне на записване и гласуване.</p></div>
      </div>
      <br />
      <div className="card">
        <h2>Класация на живо</h2>
        {!leaderboard?.length ? <p className="muted">Няма резултати.</p> : (
          <table className="table"><thead><tr><th>#</th><th>Отбор</th><th>Точки</th></tr></thead><tbody>
            {leaderboard.map((row, i) => <tr key={row.team_id}><td>{i + 1}</td><td>{row.team_name}</td><td>{Number(row.total_score).toFixed(2)}</td></tr>)}
          </tbody></table>
        )}
      </div>
    </main>
  );
}
