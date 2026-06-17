import Link from "next/link";

export default function RegisterPage() {
  return (
    <main className="container">
      <nav className="nav">
        <Link href="/" className="logo">← Като две капки боза</Link>
      </nav>

      <div className="card">
        <h2>Как искаш да се запишеш?</h2>
        <p className="muted">Избери роля. След това ще попълниш само нужните полета за нея.</p>
        <div className="grid two">
          <Link href="/register/team" className="card role-card">
            <h3>🎤 Изпълнител</h3>
            <p className="muted">Соло, дует, трио или група.</p>
          </Link>
          <Link href="/register/voter?role=judge" className="card role-card">
            <h3>⭐ Жури</h3>
            <p className="muted">Глас с най-голяма тежест.</p>
          </Link>
          <Link href="/register/voter?role=participant" className="card role-card">
            <h3>👥 Участник</h3>
            <p className="muted">Гласуващ от лагера.</p>
          </Link>
          <Link href="/register/voter?role=audience" className="card role-card">
            <h3>🎉 Публика</h3>
            <p className="muted">Най-лесното записване.</p>
          </Link>
        </div>
      </div>
    </main>
  );
}
