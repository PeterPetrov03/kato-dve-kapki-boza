"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Team = {
  id: string;
  team_name: string;
  performance_title: string;
  performance_original_artist: string | null;
  image_url: string | null;
};

type PresentationStatus =
  | "up_next"
  | "on_stage"
  | "jury"
  | "voting"
  | "voting_closed"
  | "break"
  | "final_reveal";

type PresentationSettings = {
  id: number;
  is_visible: boolean;
  status: PresentationStatus;
  team_id: string | null;
  round_number: number;
  song_title: string | null;
  original_artist: string | null;
  reveal_place: number | null;
  reveal_score: number | null;
  updated_at: string;
};

const statusLabels: Record<PresentationStatus, string> = {
  up_next: "Следващи на сцената",
  on_stage: "На сцената",
  jury: "Нека чуем нашето жури",
  voting: "Време е за гласуване",
  voting_closed: "Гласуването приключи",
  break: "Кратка пауза",
  final_reveal: "Финално класиране",
};

export default function PresentationPage() {
  const [settings, setSettings] = useState<PresentationSettings | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPresentation = useCallback(async () => {
    const { data: settingsData, error } = await supabase
      .from("presentation_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (error || !settingsData) {
      setLoading(false);
      return;
    }

    setSettings(settingsData as PresentationSettings);

    if (settingsData.team_id) {
      const { data: teamData } = await supabase
        .from("teams")
        .select(
          "id,team_name,performance_title,performance_original_artist,image_url"
        )
        .eq("id", settingsData.team_id)
        .maybeSingle();

      setTeam((teamData as Team | null) || null);
    } else {
      setTeam(null);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadPresentation();

    const channel = supabase
      .channel("presentation-screen")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "presentation_settings",
          filter: "id=eq.1",
        },
        loadPresentation
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "teams" },
        loadPresentation
      )
      .subscribe();

    const fallback = window.setInterval(loadPresentation, 5000);

    return () => {
      window.clearInterval(fallback);
      supabase.removeChannel(channel);
    };
  }, [loadPresentation]);

  if (loading) {
    return (
      <main className="presentation-screen presentation-idle">
        <div className="presentation-logo">Като две капки боза</div>
        <p>Подготвяме сцената...</p>
      </main>
    );
  }

  if (!settings?.is_visible || settings.status === "break") {
    return (
      <main className="presentation-screen presentation-idle">
        <div className="presentation-glow presentation-glow-one" />
        <div className="presentation-glow presentation-glow-two" />
        <div className="presentation-logo">Като две капки боза</div>
        <div className="presentation-idle-card">
          <span>✨</span>
          <h1>
            {settings?.status === "break" ? "Кратка пауза" : "Шоуто продължава"}
          </h1>
          <p>Следващото изпълнение започва съвсем скоро.</p>
        </div>
      </main>
    );
  }

  if (settings.status === "jury") {
    return (
      <main className="presentation-screen presentation-special-screen">
        <div className="presentation-glow presentation-glow-one" />
        <div className="presentation-glow presentation-glow-two" />
        <header className="presentation-header">
          <div className="presentation-logo">Като две капки боза</div>
          <div className="presentation-round">Кръг {settings.round_number}</div>
        </header>
        <section className="presentation-special-card">
          <span className="presentation-special-icon">🎙️</span>
          <p className="presentation-special-kicker">След изпълнението</p>
          <h1>НЕКА ЧУЕМ НАШЕТО ЖУРИ</h1>
          {team && <p className="presentation-special-team">{team.team_name}</p>}
        </section>
      </main>
    );
  }

  if (settings.status === "voting" || settings.status === "voting_closed") {
    const isVoting = settings.status === "voting";

    return (
      <main className="presentation-screen presentation-special-screen">
        <div className="presentation-glow presentation-glow-one" />
        <div className="presentation-glow presentation-glow-two" />
        <header className="presentation-header">
          <div className="presentation-logo">Като две капки боза</div>
          <div className="presentation-round">Кръг {settings.round_number}</div>
        </header>
        <section className="presentation-special-card voting-card">
          <span className="presentation-special-icon">{isVoting ? "📱" : "✅"}</span>
          <h2 className="presentation-special-kicker">
            {team?.team_name || "Като две капки боза"}
          </h2>
          <h1>{isVoting ? "ВРЕМЕ Е ЗА ГЛАСУВАНЕ" : "ГЛАСУВАНЕТО ПРИКЛЮЧИ"}</h1>
          <p className="presentation-special-team">
            {isVoting
              ? "Отвори страницата за гласуване на телефона си и оцени по петте критерия."
              : "Благодарим за вашите гласове!"}
          </p>
        </section>
      </main>
    );
  }

  if (settings.status === "final_reveal") {
    const isWinner = settings.reveal_place === 1;

    return (
      <main className={`presentation-screen presentation-final-reveal ${isWinner ? "is-winner" : ""}`}>
        <div className="presentation-glow presentation-glow-one" />
        <div className="presentation-glow presentation-glow-two" />

        <header className="presentation-header">
          <div className="presentation-logo">Като две капки боза</div>
          <div className="presentation-round">Финал</div>
        </header>

        {!team || !settings.reveal_place ? (
          <section className="presentation-final-intro">
            <span>🏆</span>
            <p>РУНД 2 ПРИКЛЮЧИ</p>
            <h1>ФИНАЛНО КЛАСИРАНЕ</h1>
            <strong>Започваме от 5-то място...</strong>
          </section>
        ) : (
          <section className="presentation-final-result">
            <div className="presentation-final-place">
              {isWinner ? "🏆" : settings.reveal_place}
            </div>

            <p>{isWinner ? "ПОБЕДИТЕЛ" : `${settings.reveal_place}-ТО МЯСТО`}</p>

            <div className="presentation-final-team">
              <div className="presentation-final-photo">
                {team.image_url ? (
                  <img src={team.image_url} alt={team.team_name} />
                ) : (
                  <span>{team.team_name.slice(0, 1).toUpperCase()}</span>
                )}
              </div>

              <div>
                <h1>{team.team_name}</h1>
                <strong>{Number(settings.reveal_score || 0).toFixed(2)} / 10</strong>
              </div>
            </div>
          </section>
        )}
      </main>
    );
  }

  if (!team) {
    return (
      <main className="presentation-screen presentation-idle">
        <div className="presentation-logo">Като две капки боза</div>
        <div className="presentation-idle-card">
          <span>🎭</span>
          <h1>Шоуто продължава</h1>
          <p>Очакваме следващия отбор.</p>
        </div>
      </main>
    );
  }

  const songTitle = settings.song_title || team.performance_title;
  const artist =
    settings.original_artist || team.performance_original_artist || "";

  return (
    <main className="presentation-screen">
      <div className="presentation-glow presentation-glow-one" />
      <div className="presentation-glow presentation-glow-two" />

      <header className="presentation-header">
        <div className="presentation-logo">Като две капки боза</div>
        <div className="presentation-round">Кръг {settings.round_number}</div>
      </header>

      <section className="presentation-stage-card">
        <div className="presentation-photo-wrap">
          {team.image_url ? (
            <img src={team.image_url} alt={team.team_name} />
          ) : (
            <div className="presentation-photo-fallback">
              {team.team_name.slice(0, 1).toUpperCase()}
            </div>
          )}
        </div>

        <div className="presentation-content">
          <div className={`presentation-status status-${settings.status}`}>
            <span />
            {statusLabels[settings.status]}
          </div>

          <p className="presentation-eyebrow">Представяме ви</p>
          <h1>{team.team_name}</h1>

          <div className="presentation-song">
            <strong>{songTitle}</strong>
            {artist && <span>Оригинал: {artist}</span>}
          </div>
        </div>
      </section>
    </main>
  );
}
