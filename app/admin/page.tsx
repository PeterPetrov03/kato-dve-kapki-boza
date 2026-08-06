"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

type AppSettings = {
  id: number;
  registration_open: boolean;
  voting_open: boolean;
  leaderboard_visible: boolean;
  updated_at?: string;
};

type Team = {
  id: string;
  team_name: string;
  team_type: string;
  performance_title: string;
  performance_original_artist: string | null;
  image_url: string | null;
  pin: string;
  created_at: string;
};

type PresentationSettings = {
  id: number;
  is_visible: boolean;
  status: "up_next" | "on_stage" | "break";
  team_id: string | null;
  round_number: number;
  song_title: string | null;
  original_artist: string | null;
  updated_at?: string;
};

type VoterRole =
  | "judge"
  | "host"
  | "participant"
  | "audience"
  | "stage_worker"
  | "technical_team"
  | "makeup_costume"
  | "paid_dancer"
  | "musician"
  | "vocal_coach";

type Voter = {
  id: string;
  name: string;
  role: VoterRole;
  pin: string;
  created_at: string;
};

type CategoryKey = "teams" | VoterRole;

type DashboardData = {
  settings: AppSettings;
  presentation: PresentationSettings;
  teams: Team[];
  voters: Voter[];
};

type RegistrationRecord = {
  id: string;
  entity: "team" | "voter";
  name: string;
  subtitle: string;
  pin: string;
};

const categories: Array<{
  key: CategoryKey;
  label: string;
  icon: string;
}> = [
  { key: "teams", label: "Участници", icon: "🎤" },
  { key: "host", label: "Водещи", icon: "🎙️" },
  { key: "judge", label: "Жури", icon: "⭐" },
  { key: "audience", label: "Публика", icon: "📣" },
  { key: "stage_worker", label: "Сценични работници", icon: "🎭" },
  { key: "technical_team", label: "Технически екип", icon: "🎛️" },
  { key: "makeup_costume", label: "Гримьори / костюмари", icon: "💄" },
  { key: "paid_dancer", label: "Платени танцьори", icon: "💃" },
  { key: "musician", label: "Музиканти", icon: "🎸" },
  { key: "vocal_coach", label: "Вокал коучове", icon: "🎼" },
];

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [adminPassword, setAdminPassword] = useState("");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [loginLoading, setLoginLoading] = useState(false);
  const [activeCategory, setActiveCategory] =
    useState<CategoryKey>("teams");
  const [search, setSearch] = useState("");
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});
  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [savingPin, setSavingPin] = useState<string | null>(null);
  const [presentationDraft, setPresentationDraft] =
    useState<PresentationSettings | null>(null);
  const [savingPresentation, setSavingPresentation] = useState(false);

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    setLoading(true);

    try {
      const response = await fetch("/api/admin/dashboard", {
        cache: "no-store",
      });

      if (response.status === 401) {
        setAuthenticated(false);
        setDashboard(null);
        setLoading(false);
        return;
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Грешка при зареждането.");
      }

      setDashboard(result);
      setPresentationDraft(result.presentation);
      setAuthenticated(true);
      setStatus("");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Грешка при зареждането."
      );
    } finally {
      setLoading(false);
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginLoading(true);
    setStatus("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: adminPassword }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Неуспешен вход.");
      }

      setAdminPassword("");
      await loadDashboard();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Неуспешен вход.");
    } finally {
      setLoginLoading(false);
    }
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthenticated(false);
    setDashboard(null);
    setStatus("");
  }

  async function updateSetting(
    key: "registration_open" | "voting_open",
    nextValue: boolean
  ) {
    if (!dashboard) return;

    const previousSettings = dashboard.settings;
    setDashboard({
      ...dashboard,
      settings: {
        ...dashboard.settings,
        [key]: nextValue,
        updated_at: new Date().toISOString(),
      },
    });
    setStatus("Запазване...");

    try {
      const response = await fetch("/api/admin/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "setting",
          key,
          value: nextValue,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Грешка при запазването.");
      }

      setDashboard((current) =>
        current ? { ...current, settings: result.settings } : current
      );
      setStatus(
        key === "registration_open"
          ? nextValue
            ? "Записването е отворено."
            : "Записването е затворено."
          : nextValue
          ? "Гласуването е отворено."
          : "Гласуването е затворено."
      );
    } catch (error) {
      setDashboard({ ...dashboard, settings: previousSettings });
      setStatus(
        error instanceof Error ? error.message : "Грешка при запазването."
      );
    }
  }

  async function updatePin(record: RegistrationRecord) {
    const recordKey = `${record.entity}:${record.id}`;
    const newPin = (pinDrafts[recordKey] ?? record.pin).trim();

    if (newPin.length < 4) {
      setStatus("PIN кодът трябва да е поне 4 символа.");
      return;
    }

    setSavingPin(recordKey);
    setStatus(`Промяна на PIN за ${record.name}...`);

    try {
      const response = await fetch("/api/admin/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "pin",
          entity: record.entity,
          id: record.id,
          pin: newPin,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Грешка при промяната на PIN.");
      }

      setDashboard((current) => {
        if (!current) return current;

        if (record.entity === "team") {
          return {
            ...current,
            teams: current.teams.map((team) =>
              team.id === record.id ? { ...team, pin: newPin } : team
            ),
          };
        }

        return {
          ...current,
          voters: current.voters.map((voter) =>
            voter.id === record.id ? { ...voter, pin: newPin } : voter
          ),
        };
      });

      setPinDrafts((current) => ({ ...current, [recordKey]: newPin }));
      setStatus(`PIN кодът на ${record.name} е променен.`);
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Грешка при промяната на PIN."
      );
    } finally {
      setSavingPin(null);
    }
  }

  async function savePresentation(next?: Partial<PresentationSettings>) {
    if (!dashboard || !presentationDraft) return;

    const payload = { ...presentationDraft, ...next };
    setPresentationDraft(payload);
    setSavingPresentation(true);
    setStatus("Запазване на презентационния екран...");

    try {
      const response = await fetch("/api/admin/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "presentation",
          presentation: {
            is_visible: payload.is_visible,
            status: payload.status,
            team_id: payload.team_id || null,
            round_number: Number(payload.round_number),
            song_title: payload.song_title?.trim() || null,
            original_artist: payload.original_artist?.trim() || null,
          },
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Грешка при презентационния екран.");
      }

      setDashboard((current) =>
        current ? { ...current, presentation: result.presentation } : current
      );
      setPresentationDraft(result.presentation);
      setStatus("Презентационният екран е обновен.");
    } catch (error) {
      setPresentationDraft(dashboard.presentation);
      setStatus(
        error instanceof Error
          ? error.message
          : "Грешка при презентационния екран."
      );
    } finally {
      setSavingPresentation(false);
    }
  }

  const categoryCounts = useMemo(() => {
    const counts = {} as Record<CategoryKey, number>;

    for (const category of categories) {
      counts[category.key] =
        category.key === "teams"
          ? dashboard?.teams.length || 0
          : dashboard?.voters.filter(
              (voter) => voter.role === category.key
            ).length || 0;
    }

    return counts;
  }, [dashboard]);

  const activeRecords = useMemo<RegistrationRecord[]>(() => {
    if (!dashboard) return [];

    const records: RegistrationRecord[] =
      activeCategory === "teams"
        ? dashboard.teams.map((team) => ({
            id: team.id,
            entity: "team" as const,
            name: team.team_name,
            subtitle: `${getTeamTypeLabel(team.team_type)} · ${team.performance_title}`,
            pin: team.pin,
          }))
        : dashboard.voters
            .filter((voter) => voter.role === activeCategory)
            .map((voter) => ({
              id: voter.id,
              entity: "voter" as const,
              name: voter.name,
              subtitle: getCategoryLabel(voter.role),
              pin: voter.pin,
            }));

    const normalizedSearch = search.trim().toLocaleLowerCase("bg-BG");

    if (!normalizedSearch) return records;

    return records.filter(
      (record) =>
        record.name.toLocaleLowerCase("bg-BG").includes(normalizedSearch) ||
        record.subtitle.toLocaleLowerCase("bg-BG").includes(normalizedSearch)
    );
  }, [activeCategory, dashboard, search]);

  if (authenticated === null || loading) {
    return (
      <main className="admin-dashboard">
        <div className="admin-message">Зареждане...</div>
      </main>
    );
  }

  if (!authenticated) {
    return (
      <main className="admin-dashboard">
        <nav className="admin-topbar">
          <Link href="/" className="admin-back">
            ← Начало
          </Link>
        </nav>

        <section className="admin-login-card">
          <div className="admin-login-icon">🔐</div>
          <h1>Админ вход</h1>
          <p>Въведи админ паролата, за да управляваш шоуто.</p>

          <form onSubmit={login} className="admin-login-form">
            <label>
              Админ парола
              <input
                type="password"
                value={adminPassword}
                onChange={(event) => setAdminPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>

            <button className="btn" type="submit" disabled={loginLoading}>
              {loginLoading ? "Влизане..." : "Влез"}
            </button>
          </form>

          {status && <div className="admin-login-error">{status}</div>}
        </section>
      </main>
    );
  }

  if (!dashboard) {
    return (
      <main className="admin-dashboard">
        <div className="admin-message">
          {status || "Неуспешно зареждане на админ панела."}
        </div>
      </main>
    );
  }

  const registrationOpen = Boolean(dashboard.settings.registration_open);
  const votingOpen = Boolean(dashboard.settings.voting_open);
  const activeCategoryInfo =
    categories.find((category) => category.key === activeCategory) ||
    categories[0];

  return (
    <main className="admin-dashboard">
      <nav className="admin-topbar">
        <Link href="/" className="admin-back">
          ← Начало
        </Link>

        <div className="admin-topbar-actions">
          <button className="admin-refresh" onClick={loadDashboard}>
            ↻ Обнови
          </button>
          <button className="admin-logout" onClick={logout}>
            Изход
          </button>
        </div>
      </nav>

      <section className="admin-header">
        <h1>Админ панел</h1>
        <p>Контрол на записването, гласуването и регистрираните хора.</p>
      </section>

      <section className="admin-status-grid">
        <div
          className={`admin-status-card ${
            registrationOpen ? "is-open" : "is-closed"
          }`}
        >
          <div className="admin-icon">{registrationOpen ? "🔓" : "🔒"}</div>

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

        <div
          className={`admin-status-card ${
            votingOpen ? "is-open" : "is-closed"
          }`}
        >
          <div className="admin-icon">{votingOpen ? "🔓" : "🔒"}</div>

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
            className={`admin-action ${
              registrationOpen ? "danger" : "success"
            }`}
            onClick={() =>
              updateSetting("registration_open", !registrationOpen)
            }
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

      {presentationDraft && (
        <section className="admin-presentation-section">
          <div className="admin-section-heading">
            <div>
              <p className="admin-section-eyebrow">Екран на живо</p>
              <h2>Презентационен екран</h2>
              <p>
                Управлявай страницата <b>/presentation</b>, която може да стои
                отворена на телевизор или проектор.
              </p>
            </div>

            <Link
              href="/presentation"
              target="_blank"
              className="admin-presentation-open"
            >
              Отвори екрана ↗
            </Link>
          </div>

          <div className="admin-presentation-grid">
            <label>
              Отбор
              <select
                value={presentationDraft.team_id || ""}
                onChange={(event) => {
                  const team =
                    dashboard.teams.find(
                      (item) => item.id === event.target.value
                    ) || null;

                  setPresentationDraft({
                    ...presentationDraft,
                    team_id: event.target.value || null,
                    song_title: team?.performance_title || "",
                    original_artist:
                      team?.performance_original_artist || "",
                  });
                }}
              >
                <option value="">Избери отбор</option>
                {dashboard.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.team_name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Кръг
              <select
                value={presentationDraft.round_number}
                onChange={(event) =>
                  setPresentationDraft({
                    ...presentationDraft,
                    round_number: Number(event.target.value),
                  })
                }
              >
                <option value={1}>Кръг 1</option>
                <option value={2}>Кръг 2</option>
              </select>
            </label>

            <label>
              Статус
              <select
                value={presentationDraft.status}
                onChange={(event) =>
                  setPresentationDraft({
                    ...presentationDraft,
                    status: event.target.value as PresentationSettings["status"],
                  })
                }
              >
                <option value="up_next">Следващи на сцената</option>
                <option value="on_stage">На сцената</option>
                <option value="break">Кратка пауза</option>
              </select>
            </label>

            <label>
              Песен
              <input
                value={presentationDraft.song_title || ""}
                onChange={(event) =>
                  setPresentationDraft({
                    ...presentationDraft,
                    song_title: event.target.value,
                  })
                }
                placeholder="Име на песента"
              />
            </label>

            <label>
              Оригинален изпълнител
              <input
                value={presentationDraft.original_artist || ""}
                onChange={(event) =>
                  setPresentationDraft({
                    ...presentationDraft,
                    original_artist: event.target.value,
                  })
                }
                placeholder="Оригинален изпълнител"
              />
            </label>
          </div>

          <div className="admin-presentation-actions">
            <button
              className="admin-presentation-save"
              onClick={() => savePresentation()}
              disabled={savingPresentation}
            >
              {savingPresentation ? "Запазване..." : "Запази промените"}
            </button>

            <button
              className={
                presentationDraft.is_visible
                  ? "admin-presentation-hide"
                  : "admin-presentation-show"
              }
              onClick={() =>
                savePresentation({
                  is_visible: !presentationDraft.is_visible,
                })
              }
              disabled={savingPresentation}
            >
              {presentationDraft.is_visible
                ? "Скрий от екрана"
                : "Покажи на екрана"}
            </button>
          </div>
        </section>
      )}

      <section className="admin-registrations-section">
        <div className="admin-section-heading">
          <div>
            <p className="admin-section-eyebrow">Регистрации</p>
            <h2>Записани по категории</h2>
          </div>
          <strong>
            {(dashboard.teams.length + dashboard.voters.length).toString()} общо
          </strong>
        </div>

        <div className="admin-category-grid">
          {categories.map((category) => (
            <button
              key={category.key}
              className={`admin-category-card ${
                activeCategory === category.key ? "is-active" : ""
              }`}
              onClick={() => {
                setActiveCategory(category.key);
                setSearch("");
              }}
            >
              <span>{category.icon}</span>
              <div>
                <strong>{category.label}</strong>
                <small>{categoryCounts[category.key]} записани</small>
              </div>
            </button>
          ))}
        </div>

        <div className="admin-registration-panel">
          <div className="admin-registration-panel-header">
            <div>
              <span>{activeCategoryInfo.icon}</span>
              <div>
                <h3>{activeCategoryInfo.label}</h3>
                <p>{categoryCounts[activeCategory]} записани в категорията</p>
              </div>
            </div>

            <input
              className="admin-registration-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Търси по име..."
            />
          </div>

          {activeRecords.length === 0 ? (
            <div className="admin-registration-empty">
              {search
                ? "Няма намерени резултати."
                : "Все още няма записани в тази категория."}
            </div>
          ) : (
            <div className="admin-registration-list">
              {activeRecords.map((record) => {
                const recordKey = `${record.entity}:${record.id}`;
                const draftPin = pinDrafts[recordKey] ?? record.pin;
                const pinChanged = draftPin.trim() !== record.pin;

                return (
                  <article className="admin-registration-row" key={recordKey}>
                    <div className="admin-registration-person">
                      <strong>{record.name}</strong>
                      <span>{record.subtitle}</span>
                    </div>

                    <div className="admin-pin-editor">
                      <label>
                        PIN код
                        <div className="admin-pin-input-wrap">
                          <input
                            type={visiblePins[recordKey] ? "text" : "password"}
                            value={draftPin}
                            minLength={4}
                            onChange={(event) =>
                              setPinDrafts((current) => ({
                                ...current,
                                [recordKey]: event.target.value,
                              }))
                            }
                          />
                          <button
                            type="button"
                            className="admin-pin-visibility"
                            onClick={() =>
                              setVisiblePins((current) => ({
                                ...current,
                                [recordKey]: !current[recordKey],
                              }))
                            }
                            aria-label={
                              visiblePins[recordKey]
                                ? "Скрий PIN кода"
                                : "Покажи PIN кода"
                            }
                          >
                            {visiblePins[recordKey] ? "🙈" : "👁️"}
                          </button>
                        </div>
                      </label>

                      <button
                        className="admin-pin-save"
                        disabled={
                          !pinChanged ||
                          draftPin.trim().length < 4 ||
                          savingPin === recordKey
                        }
                        onClick={() => updatePin(record)}
                      >
                        {savingPin === recordKey ? "Запазване..." : "Промени PIN"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <section className="admin-info-card">
        <div className="admin-info-icon">i</div>

        <div>
          <strong>{getInfoText(registrationOpen, votingOpen)}</strong>
          <p>Промените се прилагат веднага.</p>
        </div>

        <div className="admin-info-date">
          <span>Последна актуализация:</span>
          <strong>{formatDate(dashboard.settings.updated_at)}</strong>
        </div>
      </section>

      {status && <div className="admin-message">{status}</div>}
    </main>
  );
}

function getCategoryLabel(role: VoterRole) {
  return (
    categories.find((category) => category.key === role)?.label || role
  );
}

function getTeamTypeLabel(teamType: string) {
  const labels: Record<string, string> = {
    solo: "Соло",
    duet: "Дует",
    trio: "Трио",
    group: "Група",
  };

  return labels[teamType] || teamType;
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

function getInfoText(registrationOpen: boolean, votingOpen: boolean) {
  if (registrationOpen && votingOpen) return "И двете функции са отворени.";
  if (!registrationOpen && !votingOpen) return "И двете функции са затворени.";
  if (registrationOpen)
    return "Записването е отворено, а гласуването е затворено.";
  return "Гласуването е отворено, а записването е затворено.";
}
