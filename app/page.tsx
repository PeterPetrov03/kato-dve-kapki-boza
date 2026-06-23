"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

export default function HomePage() {
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);

  useEffect(() => {
    async function loadData() {
      const { data: settings } = await supabase
        .from("app_settings")
        .select("*")
        .limit(1)
        .single();

      setRegistrationOpen(settings?.registration_open ?? false);

      const { data } = await supabase
        .from("leaderboard")
        .select("*")
        .order("total_score", { ascending: false });

      setLeaderboard(data || []);
    }

    loadData();
  }, []);

  return (
    <main className="home-page">
      <nav className="home-nav">
        <Link href="/" className="home-logo">Като две капки боза</Link>

        <div className="home-actions">
          <Link href="/account" className="nav-btn light">Моят акаунт</Link>
          <Link href="/admin" className="nav-btn light">Админ</Link>
          <Link href="/register" className="nav-btn primary">Записване</Link>
        </div>
      </nav>

      <section className="home-hero">
        <div>
          <p className="eyebrow">Лагерно вечерно шоу</p>
          <h1>Като две капки боза 🎭</h1>
          <p className="hero-text">
            Изпълнения, имитации, гласуване и класация на живо.
          </p>
        </div>

        <div className="status-card">
          <span className={registrationOpen ? "status-dot open" : "status-dot closed"} />
          <div>
            <p className="status-label">Статус на записването</p>
            <h2>
              {registrationOpen === null
                ? "Зареждане..."
                : registrationOpen
                ? "Отворено"
                : "Затворено"}
            </h2>
          </div>
        </div>
      </section>

      <section className="leaderboard-card">
        <div className="section-header">
          <h2>Класация на живо</h2>
          <span>{leaderboard.length} отбора</span>
        </div>

        {leaderboard.length === 0 ? (
          <p className="empty-text">Все още няма записани точки.</p>
        ) : (
          <div className="leaderboard-list">
            {leaderboard.map((team, index) => (
              <div className="leaderboard-row" key={team.team_id || index}>
                <div className="place">{index + 1}</div>
                <div>
                  <strong>{team.team_name}</strong>
                  <p>{team.performance_title || "Без описание"}</p>
                </div>
                <span className="score">
                  {team.total_score ?? team.total_points ?? team.score ?? 0} т.
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}