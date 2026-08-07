"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Finalist = {
  id: string;
  team_id: string;
  placement: number;
  round_one_score: number;
  original_song_title: string | null;
  original_song_artist: string | null;
  selected_song_owner_team_id: string | null;
  selected_song_title: string | null;
  selected_song_artist: string | null;
  performance_order: number | null;
  tie_break_priority: number;
  team_name: string;
  image_url: string | null;
  song_owner_team_name: string | null;
  round_two_status: string | null;
  round_two_score: number;
  round_two_votes: number;
};

type RankedFinalist = {
  team_id: string;
  team_name: string;
  image_url: string | null;
  score: number;
  final_place: number;
  tie_break_priority: number;
};

type RoundTwoState = {
  show_state: {
    round_one_finalized_at: string | null;
    round_two_started_at: string | null;
    final_reveal_started_at: string | null;
    final_reveal_step: number;
  };
  presentation: {
    team_id: string | null;
    status: string;
    round_number: number;
  };
  round_one: {
    total_teams: number;
    published_count: number;
    can_finalize: boolean;
    leaderboard: Array<{
      team_id: string;
      team_name: string;
      image_url: string | null;
      performance_title: string;
      performance_original_artist: string | null;
      total_score: number;
    }>;
  };
  finalists: Finalist[];
  next_song_placement: number | null;
  song_selection_complete: boolean;
  draw_complete: boolean;
  round_two_complete: boolean;
  final_ranking: RankedFinalist[];
  unresolved_ties: Array<{
    score: number;
    teams: RankedFinalist[];
  }>;
};

type Action =
  | "finalize_round_one"
  | "choose_song"
  | "draw_next"
  | "reset_draw"
  | "start_round_two"
  | "set_performer"
  | "start_final_reveal"
  | "reveal_next"
  | "resolve_tie";

function canFinishSongSelection(
  finalists: Finalist[],
  chooser: Finalist,
  candidateSourceTeamId: string
) {
  const usedOwners = new Set(
    finalists
      .map((item) => item.selected_song_owner_team_id)
      .filter(Boolean) as string[]
  );
  usedOwners.add(candidateSourceTeamId);

  const pendingChoosers = finalists
    .filter(
      (item) =>
        item.placement >= 2 &&
        item.placement < chooser.placement &&
        !item.selected_song_owner_team_id
    )
    .sort((a, b) => b.placement - a.placement);

  function search(index: number, used: Set<string>): boolean {
    if (index >= pendingChoosers.length) return true;

    const pending = pendingChoosers[index];
    for (const source of finalists) {
      if (used.has(source.team_id) || source.team_id === pending.team_id) continue;

      const nextUsed = new Set(used);
      nextUsed.add(source.team_id);
      if (search(index + 1, nextUsed)) return true;
    }

    return false;
  }

  return search(0, usedOwners);
}

export default function RoundTwoAdminPage() {
  const [state, setState] = useState<RoundTwoState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);

  useEffect(() => {
    void loadState();

    const interval = window.setInterval(() => {
      void loadState(false);
    }, 3000);

    return () => window.clearInterval(interval);
  }, []);

  async function loadState(showLoader = true) {
    if (showLoader) setLoading(true);

    try {
      const response = await fetch("/api/admin/round-two", { cache: "no-store" });
      const result = await response.json();

      if (response.status === 401) {
        setUnauthorized(true);
        setState(null);
        return;
      }

      if (!response.ok) throw new Error(result.error || "Неуспешно зареждане.");
      setUnauthorized(false);
      setState(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Неуспешно зареждане.");
    } finally {
      if (showLoader) setLoading(false);
    }
  }

  async function runAction(action: Action, payload: Record<string, string> = {}) {
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/round-two", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Действието не успя.");
      setState(result.state);

      const successMessages: Partial<Record<Action, string>> = {
        finalize_round_one: "Рунд 1 е приключен и Топ 5 са заключени.",
        choose_song: "Песента е записана.",
        draw_next: "Изтеглен е следващият финалист.",
        reset_draw: "Жребият е нулиран.",
        start_round_two: "Рунд 2 започна.",
        set_performer: "Финалистът е зареден на презентационния екран.",
        start_final_reveal: "Финалното разкриване е стартирано.",
        reveal_next: "Разкрито е следващото място.",
        resolve_tie: "Тайбрекът е записан.",
      };
      setMessage(successMessages[action] || "Готово.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Действието не успя.");
    } finally {
      setBusy(false);
    }
  }

  const orderedFinalists = useMemo(
    () =>
      [...(state?.finalists || [])].sort(
        (a, b) => (a.performance_order || 99) - (b.performance_order || 99)
      ),
    [state?.finalists]
  );

  if (loading) {
    return (
      <main className="round-two-admin">
        <div className="round-two-loading">Подготвям Рунд 2...</div>
      </main>
    );
  }

  if (unauthorized) {
    return (
      <main className="round-two-admin">
        <section className="round-two-auth-card">
          <span>🔐</span>
          <h1>Нужен е админ вход</h1>
          <p>Първо влез през основния админ панел.</p>
          <Link href="/admin" className="round-two-primary-link">
            Към админ панела
          </Link>
        </section>
      </main>
    );
  }

  if (!state) return null;

  const roundOneDone = Boolean(state.show_state.round_one_finalized_at);
  const roundTwoStarted = Boolean(state.show_state.round_two_started_at);
  const revealStarted = Boolean(state.show_state.final_reveal_started_at);
  const revealStep = Number(state.show_state.final_reveal_step || 0);
  const currentTie = state.unresolved_ties[0] || null;
  const selectedSongOwners = new Set(
    state.finalists
      .map((finalist) => finalist.selected_song_owner_team_id)
      .filter(Boolean) as string[]
  );

  return (
    <main className="round-two-admin">
      <nav className="round-two-topbar">
        <Link href="/admin">← Основен админ</Link>
        <Link href="/presentation" target="_blank">
          Отвори презентацията ↗
        </Link>
      </nav>

      <header className="round-two-hero">
        <div>
          <p>ФИНАЛЕН ЕТАП</p>
          <h1>Управление на Рунд 2</h1>
          <span>
            Топ 5 → избор на чужди песни → жребий → финал → разкриване 5 → 1.
          </span>
        </div>
        <div className="round-two-hero-badge">🏆</div>
      </header>

      {message && <div className="round-two-message">{message}</div>}

      <section className="round-two-step-card">
        <div className="round-two-step-head">
          <div className="round-two-step-number">1</div>
          <div>
            <p>КРАЙ НА ПЪРВИЯ КРЪГ</p>
            <h2>Заключи Топ 5</h2>
          </div>
          <span className={roundOneDone ? "step-done" : "step-waiting"}>
            {roundOneDone ? "✓ Готово" : `${state.round_one.published_count}/${state.round_one.total_teams}`}
          </span>
        </div>

        {!roundOneDone ? (
          <>
            <p className="round-two-help">
              Бутонът става достъпен когато всички отбори имат публикуван резултат от Рунд 1.
              Топ 5 се взимат автоматично от класацията.
            </p>
            <button
              className="round-two-main-button"
              disabled={busy || !state.round_one.can_finalize}
              onClick={() => runAction("finalize_round_one")}
            >
              🏁 Приключи Рунд 1 и заключи Топ 5
            </button>
          </>
        ) : (
          <div className="round-two-finalists-strip">
            {state.finalists.map((finalist) => (
              <div key={finalist.team_id}>
                <b>{finalist.placement}</b>
                <span>{finalist.team_name}</span>
                <small>{finalist.round_one_score.toFixed(2)}</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`round-two-step-card ${!roundOneDone ? "is-disabled" : ""}`}>
        <div className="round-two-step-head">
          <div className="round-two-step-number">2</div>
          <div>
            <p>ИЗБОР НА ПЕСНИ</p>
            <h2>5-то място избира първо</h2>
          </div>
          <span className={state.song_selection_complete ? "step-done" : "step-waiting"}>
            {state.song_selection_complete ? "✓ Готово" : "5 → 4 → 3 → 2 → 1"}
          </span>
        </div>

        <p className="round-two-help">
          Всеки от 5-то до 2-ро място трябва да вземе песен на друг финалист. На 1-вото място
          автоматично остава последната песен — тя може да е и собствената му.
        </p>

        <div className="song-pick-list">
          {[...state.finalists]
            .sort((a, b) => b.placement - a.placement)
            .map((finalist) => {
              const isCurrent = state.next_song_placement === finalist.placement;
              const availableSongs = state.finalists.filter(
                (source) =>
                  source.team_id !== finalist.team_id &&
                  !selectedSongOwners.has(source.team_id) &&
                  canFinishSongSelection(state.finalists, finalist, source.team_id)
              );

              return (
                <article
                  className={`song-pick-card ${isCurrent ? "is-current" : ""}`}
                  key={finalist.team_id}
                >
                  <div className="song-pick-title">
                    <span>{finalist.placement}</span>
                    <div>
                      <strong>{finalist.team_name}</strong>
                      <small>
                        {finalist.placement === 1 ? "Получава последната останала песен" : "Избира чужда песен"}
                      </small>
                    </div>
                  </div>

                  {finalist.selected_song_title ? (
                    <div className="song-picked">
                      <span>✓</span>
                      <div>
                        <strong>{finalist.selected_song_title}</strong>
                        <small>
                          песен на {finalist.song_owner_team_name || "финалист"}
                          {finalist.selected_song_artist ? ` · ${finalist.selected_song_artist}` : ""}
                        </small>
                      </div>
                    </div>
                  ) : isCurrent ? (
                    <div className="song-options">
                      {availableSongs.map((source) => (
                        <button
                          key={source.team_id}
                          disabled={busy}
                          onClick={() =>
                            runAction("choose_song", {
                              team_id: finalist.team_id,
                              source_team_id: source.team_id,
                            })
                          }
                        >
                          <strong>{source.original_song_title}</strong>
                          <small>{source.team_name}</small>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="song-locked">🔒 Изчаква реда си</div>
                  )}
                </article>
              );
            })}
        </div>
      </section>

      <section className={`round-two-step-card ${!state.song_selection_complete ? "is-disabled" : ""}`}>
        <div className="round-two-step-head">
          <div className="round-two-step-number">3</div>
          <div>
            <p>СЛУЧАЕН ЖРЕБИЙ</p>
            <h2>Ред на изпълненията</h2>
          </div>
          <span className={state.draw_complete ? "step-done" : "step-waiting"}>
            {state.draw_complete ? "✓ Готово" : `${state.finalists.filter((f) => f.performance_order).length}/5`}
          </span>
        </div>

        <div className="draw-board">
          <div className="draw-order-list">
            {[1, 2, 3, 4, 5].map((order) => {
              const finalist = state.finalists.find((item) => item.performance_order === order);
              return (
                <div className="draw-order-row" key={order}>
                  <b>{order}</b>
                  <span>{finalist ? finalist.team_name : "—"}</span>
                  {finalist && <small>{finalist.selected_song_title}</small>}
                </div>
              );
            })}
          </div>

          <div className="draw-controls">
            <button
              className="round-two-main-button"
              disabled={busy || !state.song_selection_complete || state.draw_complete || roundTwoStarted}
              onClick={() => runAction("draw_next")}
            >
              🎲 Изтегли следващ
            </button>
            <button
              className="round-two-secondary-button"
              disabled={busy || roundTwoStarted || !state.finalists.some((f) => f.performance_order)}
              onClick={() => runAction("reset_draw")}
            >
              Нулирай жребия
            </button>
          </div>
        </div>
      </section>

      <section className={`round-two-step-card ${!state.draw_complete ? "is-disabled" : ""}`}>
        <div className="round-two-step-head">
          <div className="round-two-step-number">4</div>
          <div>
            <p>ФИНАЛ</p>
            <h2>Рунд 2 започва от 0</h2>
          </div>
          <span className={roundTwoStarted ? "step-done" : "step-waiting"}>
            {roundTwoStarted ? "● Рунд 2 е активен" : "Готов за старт"}
          </span>
        </div>

        {!roundTwoStarted ? (
          <button
            className="round-two-start-button"
            disabled={busy || !state.draw_complete}
            onClick={() => runAction("start_round_two")}
          >
            🚀 Стартирай Рунд 2
          </button>
        ) : (
          <>
            <p className="round-two-help">
              Избери кой финалист е следващ. Това зарежда правилния отбор и неговата нова песен на
              презентационния екран. Самото гласуване управляваш от основния админ панел.
            </p>

            <div className="round-two-performance-list">
              {orderedFinalists.map((finalist) => {
                const isOnPresentation =
                  state.presentation.round_number === 2 && state.presentation.team_id === finalist.team_id;
                return (
                  <article className={`round-two-performance ${isOnPresentation ? "is-active" : ""}`} key={finalist.team_id}>
                    <div className="round-two-performance-order">{finalist.performance_order}</div>
                    <div className="round-two-performance-copy">
                      <strong>{finalist.team_name}</strong>
                      <span>{finalist.selected_song_title}</span>
                      <small>
                        {finalist.round_two_status === "closed"
                          ? `✓ Гласуването е приключило · ${finalist.round_two_votes} гласа`
                          : finalist.round_two_status === "open"
                          ? "● Гласуване на живо"
                          : finalist.round_two_status === "jury"
                          ? "Журито коментира"
                          : "Още не е гласувано"}
                      </small>
                    </div>
                    <button
                      disabled={busy || revealStarted}
                      onClick={() => runAction("set_performer", { team_id: finalist.team_id })}
                    >
                      {isOnPresentation ? "На екрана" : "Покажи на екрана"}
                    </button>
                  </article>
                );
              })}
            </div>

            <Link href="/admin" className="round-two-voting-link">
              🎙️ Към управлението на жури и гласуване
            </Link>
          </>
        )}
      </section>

      <section className={`round-two-step-card ${!roundTwoStarted ? "is-disabled" : ""}`}>
        <div className="round-two-step-head">
          <div className="round-two-step-number">5</div>
          <div>
            <p>ФИНАЛНО РАЗКРИВАНЕ</p>
            <h2>5 → 4 → 3 → 2 → 🏆 1</h2>
          </div>
          <span className={revealStep >= 5 ? "step-done" : "step-waiting"}>
            {revealStep >= 5 ? "🏆 Победителят е разкрит" : `${revealStep}/5 разкрити`}
          </span>
        </div>

        {!state.round_two_complete ? (
          <div className="round-two-not-ready">
            <strong>Още не сме готови за финала.</strong>
            <p>Трябва и петте финалиста да имат приключило гласуване в Рунд 2.</p>
          </div>
        ) : currentTie ? (
          <div className="tie-break-card">
            <span>⚠️</span>
            <div>
              <h3>Равен резултат: {currentTie.score.toFixed(2)}</h3>
              <p>
                Пуснете допълнителната песен и гласувайте в залата. После натисни отбора, който
                печели този тайбрек. Приложението няма да провежда това гласуване.
              </p>
              <div className="tie-break-actions">
                {currentTie.teams.map((team) => (
                  <button
                    key={team.team_id}
                    disabled={busy}
                    onClick={() => runAction("resolve_tie", { team_id: team.team_id })}
                  >
                    Победител: {team.team_name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="admin-final-ranking-preview">
              <p>Тази класация се вижда само от админа до края на разкриването.</p>
              {state.final_ranking.map((team) => (
                <div key={team.team_id}>
                  <b>{team.final_place}</b>
                  <span>{team.team_name}</span>
                  <strong>{team.score.toFixed(2)}</strong>
                </div>
              ))}
            </div>

            {!revealStarted ? (
              <button
                className="round-two-start-button"
                disabled={busy}
                onClick={() => runAction("start_final_reveal")}
              >
                ✨ Стартирай финалното разкриване
              </button>
            ) : revealStep < 5 ? (
              <button
                className="round-two-reveal-button"
                disabled={busy}
                onClick={() => runAction("reveal_next")}
              >
                {revealStep === 4
                  ? "🏆 Разкрий ПОБЕДИТЕЛЯ"
                  : `Разкрий ${5 - revealStep}-то място →`}
              </button>
            ) : (
              <div className="round-two-winner-done">🏆 Финалното класиране е разкрито.</div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
