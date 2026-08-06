"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";

type AppSettings = {
  registration_open: boolean;
  voting_open: boolean;
  leaderboard_visible: boolean;
};

type LeaderboardTeam = {
  team_id: string;
  team_name: string;
  performance_title?: string;
  image_url?: string | null;
  total_score?: number;
  total_points?: number;
  score?: number;
};

export default function HomePage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardTeam[]>([]);

  const topFiveTeams = leaderboard.slice(0, 5);

  useEffect(() => {
    loadHomeData();

    const interval = setInterval(() => {
      loadHomeData();
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  async function loadHomeData() {
    const { data: settingsData } = await supabase
      .from("app_settings")
      .select("registration_open, voting_open, leaderboard_visible")
      .eq("id", 1)
      .single();

    const { data: leaderboardData } = await supabase
      .from("leaderboard")
      .select("*")
      .order("total_score", { ascending: false });

    setSettings(settingsData || null);
    setLeaderboard(leaderboardData || []);
  }

  function getScore(team: LeaderboardTeam) {
    return team.total_score ?? team.total_points ?? team.score ?? 0;
  }

  return (
    <main className="home-page">
      <nav className="home-nav">
        <Link href="/" className="home-logo">
          Като две капки боза
        </Link>

        <div className="home-actions">
          <Link href="/account" className="nav-btn light">
            Моят акаунт
          </Link>

          <Link href="/admin" className="nav-btn light">
            Админ
          </Link>

          <Link href="/register" className="nav-btn primary">
            Записване
          </Link>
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

        <div className="status-stack">
          <div className="status-card">
            <span
              className={
                settings?.registration_open
                  ? "status-dot open"
                  : "status-dot closed"
              }
            />

            <div>
              <p className="status-label">Записване</p>
              <h2>
                {settings === null
                  ? "Зареждане..."
                  : settings.registration_open
                  ? "Отворено"
                  : "Затворено"}
              </h2>
            </div>
          </div>

          <div className="status-card">
            <span
              className={
                settings?.voting_open
                  ? "status-dot open"
                  : "status-dot closed"
              }
            />

            <div>
              <p className="status-label">Гласуване</p>
              <h2>
                {settings === null
                  ? "Зареждане..."
                  : settings.voting_open
                  ? "Отворено"
                  : "Затворено"}
              </h2>
            </div>
          </div>
        </div>
      </section>

      <section className="leaderboard-card">
        <div className="section-header">
          <div>
            <h2>Класация на живо</h2>
            <span>Топ 5 от {leaderboard.length} отбора</span>
          </div>

          <Link href="/leaderboard" className="leaderboard-link">
            Виж цялата класация
          </Link>
        </div>

        {leaderboard.length === 0 ? (
          <p className="empty-text">Все още няма записани точки.</p>
        ) : (
          <div className="leaderboard-list">
            {topFiveTeams.map((team, index) => (
              <div className="leaderboard-row" key={team.team_id || index}>
                <div className="place">{index + 1}</div>

                <div className="leaderboard-team">
                  <div className="leaderboard-avatar">
                    {team.image_url ? (
                      <img src={team.image_url} alt={team.team_name} />
                    ) : (
                      <span>{team.team_name.slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>

                  <div>
                    <strong>{team.team_name}</strong>
                    <p>{team.performance_title || "Без описание"}</p>
                  </div>
                </div>

                <span className="score">{getScore(team).toFixed(2)} т.</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}