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

type RoundTwoFinalist = {
  team_id: string;
  team_name: string;
  image_url: string | null;
  round_one_placement: number;
  selected_song_title: string | null;
  selected_song_artist: string | null;
  performance_order: number | null;
  total_score: number | null;
  final_place: number | null;
};

export default function HomePage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardTeam[]>([]);
  const [roundTwoFinalists, setRoundTwoFinalists] = useState<RoundTwoFinalist[]>([]);

  const topFiveTeams = leaderboard.slice(0, 5);
  const roundTwoFinished =
    roundTwoFinalists.length > 0 &&
    roundTwoFinalists.every((finalist) => finalist.final_place !== null);

  const visibleFinalists = [...roundTwoFinalists].sort((a, b) => {
    if (roundTwoFinished) {
      return Number(a.final_place || 99) - Number(b.final_place || 99);
    }

    return Number(a.performance_order || 99) - Number(b.performance_order || 99);
  });

  useEffect(() => {
    loadHomeData();

    const interval = setInterval(() => {
      loadHomeData();
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  async function loadHomeData() {
    const [settingsResult, leaderboardResult, finalistsResult] = await Promise.all([
      supabase
        .from("app_settings")
        .select("registration_open, voting_open, leaderboard_visible")
        .eq("id", 1)
        .single(),
      supabase
        .from("leaderboard")
        .select("*")
        .order("total_score", { ascending: false }),
      supabase.from("round_two_finalists_public").select("*"),
    ]);

    setSettings(settingsResult.data || null);
    setLeaderboard(leaderboardResult.data || []);
    setRoundTwoFinalists((finalistsResult.data || []) as RoundTwoFinalist[]);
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

          <Link
            href="/vote"
            className={`nav-btn ${settings?.voting_open ? "primary" : "light"}`}
          >
            {settings?.voting_open ? "Гласувай сега" : "Гласуване"}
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

      {settings?.voting_open && (
        <section className="home-voting-alert" aria-live="polite">
          <div className="home-voting-alert-icon">📱</div>

          <div className="home-voting-alert-copy">
            <span className="home-voting-alert-kicker">Гласуването е отворено</span>
            <h2>Време е да дадеш своята оценка!</h2>
            <p>
              Пет критерия, само един вот за текущото изпълнение.
            </p>
          </div>

          <Link href="/vote" className="home-voting-alert-button">
            Гласувай сега →
          </Link>
        </section>
      )}

      <section className="leaderboard-card">
        <div className="section-header">
          <div>
            <h2>Класация · Рунд 1</h2>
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

      {roundTwoFinalists.length > 0 && (
        <section className="leaderboard-card round-two-public-card">
          <div className="section-header">
            <div>
              <p className="round-two-public-kicker">🏆 ФИНАЛ</p>
              <h2>{roundTwoFinished ? "Крайно класиране · Рунд 2" : "Финалисти · Рунд 2"}</h2>
              <span>
                {roundTwoFinished
                  ? "Рунд 2 започна от нулата и определи крайния победител."
                  : "Резултатите остават скрити до финалното разкриване."}
              </span>
            </div>

            <Link href="/leaderboard" className="leaderboard-link">
              Виж целия финал
            </Link>
          </div>

          <div className="leaderboard-list">
            {visibleFinalists.map((finalist, index) => (
              <div className="leaderboard-row" key={finalist.team_id}>
                <div
                  className={`place ${
                    roundTwoFinished && finalist.final_place === 1 ? "winner-place" : ""
                  }`}
                >
                  {roundTwoFinished
                    ? finalist.final_place
                    : finalist.performance_order || index + 1}
                </div>

                <div className="leaderboard-team">
                  <div className="leaderboard-avatar">
                    {finalist.image_url ? (
                      <img src={finalist.image_url} alt={finalist.team_name} />
                    ) : (
                      <span>{finalist.team_name.slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>

                  <div>
                    <strong>
                      {roundTwoFinished && finalist.final_place === 1 ? "🏆 " : ""}
                      {finalist.team_name}
                    </strong>
                    <p>
                      {finalist.selected_song_title || "Песента за финала"}
                      {finalist.selected_song_artist
                        ? ` · ${finalist.selected_song_artist}`
                        : ""}
                    </p>
                  </div>
                </div>

                <span className="score">
                  {roundTwoFinished && finalist.total_score !== null
                    ? `${Number(finalist.total_score).toFixed(2)} т.`
                    : "Скрит"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}