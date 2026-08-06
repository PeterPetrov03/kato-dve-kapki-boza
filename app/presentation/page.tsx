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

type PresentationSettings = {
  id: number;
  is_visible: boolean;
  status: "up_next" | "on_stage" | "break";
  team_id: string | null;
  round_number: number;
  song_title: string | null;
  original_artist: string | null;
  updated_at: string;
};

const statusLabels = {
  up_next: "Следващи на сцената",
  on_stage: "На сцената",
  break: "Кратка пауза",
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
        .select("id,team_name,performance_title,performance_original_artist,image_url")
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
        { event: "*", schema: "public", table: "presentation_settings", filter: "id=eq.1" },
        loadPresentation,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "teams" },
        loadPresentation,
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

  if (!settings?.is_visible || settings.status === "break" || !team) {
    return (
      <main className="presentation-screen presentation-idle">
        <div className="presentation-glow presentation-glow-one" />
        <div className="presentation-glow presentation-glow-two" />
        <div className="presentation-logo">Като две капки боза</div>
        <div className="presentation-idle-card">
          <span>✨</span>
          <h1>{settings?.status === "break" ? "Кратка пауза" : "Шоуто продължава"}</h1>
          <p>Следващото изпълнение започва съвсем скоро.</p>
        </div>
      </main>
    );
  }

  const songTitle = settings.song_title || team.performance_title;
  const artist = settings.original_artist || team.performance_original_artist || "";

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
