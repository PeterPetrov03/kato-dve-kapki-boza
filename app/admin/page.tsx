"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type AppSettings = {
  id: number;
  registration_open: boolean;
  voting_open: boolean;
  leaderboard_visible: boolean;
  updated_at?: string;
};

export default function AdminPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    setLoading(true);

    const { data, error } = await supabase
      .from("app_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (error) {
      setStatus(error.message);
    } else {
      setSettings(data);
    }

    setLoading(false);
  }

  async function updateSetting(
    key: "registration_open" | "voting_open",
    nextValue: boolean
  ) {
    if (!settings) return;

    const previousSettings = settings;

    setSettings({
      ...settings,
      [key]: nextValue,
      updated_at: new Date().toISOString(),
    });

    setStatus("Записване...");

    const { error } = await supabase
      .from("app_settings")
      .update({
        [key]: nextValue,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1);

    if (error) {
      setSettings(previousSettings);
      setStatus(error.message);
      return;
    }

    setStatus(
      key === "registration_open"
        ? nextValue
          ? "Записването е отворено."
          : "Записването е затворено."
        : nextValue
        ? "Гласуването е отворено."
        : "Гласуването е затворено."
    );

    loadSettings();
  }

  function formatDate(date?: string) {
    if (!date) return "Няма данни";

    return new Intl.DateTimeFormat("bg-BG", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(date));
  }

  const registrationOpen = Boolean(settings?.registration_open);
  const votingOpen = Boolean(settings?.voting_open);

  return (
    <main className="admin-dashboard">
      <nav className="admin-topbar">
        <Link href="/" className="admin-back">
          ← Начало
        </Link>

        <button className="admin-refresh" onClick={loadSettings}>
          ↻ Обнови
        </button>
      </nav>

      <section className="admin-header">
        <h1>Админ панел</h1>
        <p>Контрол на записването и гласуването.</p>
      </section>

      {loading ? (
        <div className="admin-message">Зареждане...</div>
      ) : (
        <>
          <section className="admin-status-grid">
            <div className={`admin-status-card ${registrationOpen ? "is-open" : "is-closed"}`}>
              <div className="admin-icon">
                {registrationOpen ? "🔓" : "🔒"}
              </div>

              <div>
                <p>Записване</p>
                <h2>{registrationOpen ? "Отворено" : "Затворено"}</h2>
                <span>
                  {registrationOpen
                    ? "В момента записването е отворено."
                    : "В момента записването е затворено."}
                </span>
              </div>
            </div>

            <div className={`admin-status-card ${votingOpen ? "is-open" : "is-closed"}`}>
              <div className="admin-icon">
                {votingOpen ? "🔓" : "🔒"}
              </div>

              <div>
                <p>Гласуване</p>
                <h2>{votingOpen ? "Отворено" : "Затворено"}</h2>
                <span>
                  {votingOpen
                    ? "В момента гласуването е отворено."
                    : "В момента гласуването е затворено."}
                </span>
              </div>
            </div>
          </section>

          <section className="admin-actions-section">
            <h2>Действия</h2>

            <div className="admin-actions-grid">
              <button
                className={`admin-action ${registrationOpen ? "danger" : "success"}`}
                onClick={() => updateSetting("registration_open", !registrationOpen)}
              >
                <span>{registrationOpen ? "🔒" : "🔓"}</span>

                <div>
                  <strong>
                    {registrationOpen
                      ? "Затваряне на записването"
                      : "Отваряне на записването"}
                  </strong>
                  <p>
                    {registrationOpen
                      ? "Спрете възможността за нови регистрации."
                      : "Позволете нови регистрации."}
                  </p>
                </div>

                <b>›</b>
              </button>

              <button
                className={`admin-action ${votingOpen ? "danger" : "gold"}`}
                onClick={() => updateSetting("voting_open", !votingOpen)}
              >
                <span>{votingOpen ? "🔒" : "🔓"}</span>

                <div>
                  <strong>
                    {votingOpen
                      ? "Затваряне на гласуването"
                      : "Отваряне на гласуването"}
                  </strong>
                  <p>
                    {votingOpen
                      ? "Спрете възможността за нови гласове."
                      : "Позволете гласуване."}
                  </p>
                </div>

                <b>›</b>
              </button>
            </div>
          </section>

          <section className="admin-info-card">
            <div className="admin-info-icon">i</div>

            <div>
              <strong>{getInfoText(registrationOpen, votingOpen)}</strong>
              <p>Промените се прилагат веднага и се виждат на началната страница.</p>
            </div>

            <div className="admin-info-date">
              <span>Последна актуализация:</span>
              <strong>{formatDate(settings?.updated_at)}</strong>
            </div>
          </section>
        </>
      )}

      {status && <div className="admin-message">{status}</div>}
    </main>
  );
}

function getInfoText(registrationOpen: boolean, votingOpen: boolean) {
  if (registrationOpen && votingOpen) return "И двете функции са отворени.";
  if (!registrationOpen && !votingOpen) return "И двете функции са затворени.";
  if (registrationOpen) return "Записването е отворено, а гласуването е затворено.";
  return "Гласуването е отворено, а записването е затворено.";
}