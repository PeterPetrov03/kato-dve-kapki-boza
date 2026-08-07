"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type VoteGroup = "jury" | "participant" | "audience";
type IdentityKind = "voter" | "participant";

type VoteIdentity = {
  kind: IdentityKind;
  id: string;
  name: string;
  role: string;
  group: VoteGroup;
  team_id?: string | null;
  team_name?: string | null;
  pin: string;
};

type TeamLogin = {
  id: string;
  team_name: string;
  members: Array<{ id: string; name: string }>;
};

type SessionState = {
  voting_open: boolean;
  phase: string;
  round_number: number;
  team: {
    id: string;
    team_name: string;
    performance_title: string;
    performance_original_artist: string | null;
    image_url: string | null;
  } | null;
  session: {
    id: string;
    team_id: string;
    round_number: number;
    status: "jury" | "open" | "closed";
  } | null;
};

type Eligibility = {
  can_vote: boolean;
  has_voted: boolean;
  reason: string | null;
};

type ScoreKey =
  | "vocal_score"
  | "imitation_score"
  | "stage_score"
  | "costume_score"
  | "fun_score";

const criteria: Array<{ key: ScoreKey; label: string; hint: string; icon: string }> = [
  {
    key: "vocal_score",
    label: "Вокал",
    hint: "Глас, интонация и музикално изпълнение",
    icon: "🎤",
  },
  {
    key: "imitation_score",
    label: "Имитация",
    hint: "Колко убедително е пресъздаден образът",
    icon: "🎭",
  },
  {
    key: "stage_score",
    label: "Сценично присъствие",
    hint: "Енергия, движение и контакт с публиката",
    icon: "✨",
  },
  {
    key: "costume_score",
    label: "Костюм и визия",
    hint: "Образ, грим, костюм и цялостна визия",
    icon: "👗",
  },
  {
    key: "fun_score",
    label: "Цялостно изпълнение",
    hint: "Общото усещане и колко запомнящо се беше",
    icon: "🔥",
  },
];

const roleLabels: Record<string, string> = {
  judge: "Жури",
  participant: "Участник",
  audience: "Публика",
  host: "Водещ",
  stage_worker: "Сценичен работник",
  technical_team: "Технически екип",
  makeup_costume: "Гримьор / костюмар",
  paid_dancer: "Танцьор",
  musician: "Музикант",
  vocal_coach: "Вокал коуч",
};

const groupLabels: Record<VoteGroup, string> = {
  jury: "Жури · 60%",
  participant: "Участници · 30%",
  audience: "Общ вот · 10%",
};

const emptyScores: Record<ScoreKey, number> = {
  vocal_score: 0,
  imitation_score: 0,
  stage_score: 0,
  costume_score: 0,
  fun_score: 0,
};

const STORAGE_KEY = "kdb_vote_identity";

export default function VotePage() {
  const [pin, setPin] = useState("");
  const [identity, setIdentity] = useState<VoteIdentity | null>(null);
  const [teamLogin, setTeamLogin] = useState<TeamLogin | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [session, setSession] = useState<SessionState | null>(null);
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [scores, setScores] = useState<Record<ScoreKey, number>>(emptyScores);
  const [status, setStatus] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch("/api/vote/session", { cache: "no-store" });
      const result = await response.json();
      if (response.ok) setSession(result);
    } catch {
      // Polling will try again automatically.
    }
  }, []);

  useEffect(() => {
    loadSession();
    const interval = window.setInterval(loadSession, 2000);
    return () => window.clearInterval(interval);
  }, [loadSession]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as VoteIdentity;
      if (parsed?.id && parsed?.pin && parsed?.kind) {
        setIdentity(parsed);
      }
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const checkEligibility = useCallback(async () => {
    if (!identity || !session?.session) {
      setEligibility(null);
      return;
    }

    try {
      const response = await fetch("/api/vote/eligibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: identity.pin,
          kind: identity.kind,
          id: identity.id,
          session_id: session.session.id,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setEligibility({
          can_vote: false,
          has_voted: false,
          reason: result.error || "Неуспешна проверка.",
        });
        return;
      }

      setEligibility(result);
    } catch {
      setEligibility({
        can_vote: false,
        has_voted: false,
        reason: "Неуспешна връзка със системата за гласуване.",
      });
    }
  }, [identity, session?.session?.id, session?.session?.status]);

  useEffect(() => {
    setScores(emptyScores);
    setStatus("");
    checkEligibility();
  }, [checkEligibility]);

  async function login() {
    const cleanPin = pin.trim();
    if (cleanPin.length < 4) {
      setStatus("Въведи валиден PIN код.");
      return;
    }

    setLoginLoading(true);
    setStatus("");
    setTeamLogin(null);

    try {
      const response = await fetch("/api/vote/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: cleanPin }),
      });
      const result = await response.json();

      if (!response.ok) {
        setStatus(result.error || "Неуспешен вход.");
        return;
      }

      if (result.kind === "voter") {
        const nextIdentity: VoteIdentity = {
          kind: "voter",
          id: result.identity.id,
          name: result.identity.name,
          role: result.identity.role,
          group: result.identity.group,
          team_id: result.identity.team_id,
          pin: cleanPin,
        };
        saveIdentity(nextIdentity);
        return;
      }

      const teamData: TeamLogin = {
        id: result.team.id,
        team_name: result.team.team_name,
        members: result.members || [],
      };

      if (teamData.members.length === 0) {
        setStatus("Към този отбор няма добавени участници.");
        return;
      }

      setTeamLogin(teamData);
      setSelectedMemberId(
        teamData.members.length === 1 ? teamData.members[0].id : ""
      );
    } catch {
      setStatus("Неуспешна връзка при входа.");
    } finally {
      setLoginLoading(false);
    }
  }

  function continueAsParticipant() {
    if (!teamLogin || !selectedMemberId) {
      setStatus("Избери своето име.");
      return;
    }

    const member = teamLogin.members.find((item) => item.id === selectedMemberId);
    if (!member) return;

    const nextIdentity: VoteIdentity = {
      kind: "participant",
      id: member.id,
      name: member.name,
      role: "participant",
      group: "participant",
      team_id: teamLogin.id,
      team_name: teamLogin.team_name,
      pin: pin.trim(),
    };

    saveIdentity(nextIdentity);
  }

  function saveIdentity(nextIdentity: VoteIdentity) {
    setIdentity(nextIdentity);
    setTeamLogin(null);
    setStatus("");
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextIdentity));
  }

  function logout() {
    setIdentity(null);
    setTeamLogin(null);
    setEligibility(null);
    setPin("");
    setStatus("");
    setScores(emptyScores);
    window.localStorage.removeItem(STORAGE_KEY);
  }

  async function submitVote() {
    if (!identity || !session?.session) return;

    const missing = criteria.some((criterion) => scores[criterion.key] < 1);
    if (missing) {
      setStatus("Дай оценка от 1 до 10 на всичките пет критерия.");
      return;
    }

    setSubmitting(true);
    setStatus("Изпращане на гласа...");

    try {
      const response = await fetch("/api/vote/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: identity.pin,
          kind: identity.kind,
          id: identity.id,
          session_id: session.session.id,
          scores,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        setStatus(result.error || "Гласът не беше записан.");
        await checkEligibility();
        return;
      }

      setEligibility({
        can_vote: false,
        has_voted: true,
        reason: "Гласът ти за това изпълнение е записан.",
      });
      setStatus("Гласът е записан! Благодарим. 🙌");
    } catch {
      setStatus("Неуспешна връзка при изпращането на гласа.");
    } finally {
      setSubmitting(false);
    }
  }

  const averageScore = useMemo(() => {
    const values = criteria.map((criterion) => scores[criterion.key]).filter(Boolean);
    if (values.length !== criteria.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }, [scores]);

  const currentTeam = session?.team;
  const isOpen = Boolean(session?.voting_open && session?.session?.status === "open");

  return (
    <main className="vote-page">
      <div className="vote-shell">
        <nav className="vote-nav">
          <a href="/" className="register-back">
            ← Начало
          </a>
          {identity && (
            <button className="vote-logout" onClick={logout}>
              Смени профил
            </button>
          )}
        </nav>

        {!identity ? (
          <section className="vote-login-card">
            <div className="vote-login-icon">🗳️</div>
            <p className="vote-eyebrow">Гласуване на живо</p>
            <h1>Влез с твоя PIN</h1>
            <p>
              Веднъж влязъл, можеш да оставиш страницата отворена. Когато
              администраторът отвори гласуването, формата ще се появи автоматично.
            </p>

            <div className="vote-login-form">
              <label>
                PIN код
                <input
                  value={pin}
                  onChange={(event) => setPin(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") login();
                  }}
                  placeholder="Например: 1234"
                  autoComplete="off"
                />
              </label>
              <button className="register-main-btn" onClick={login} disabled={loginLoading}>
                {loginLoading ? "Проверка..." : "Влез"}
              </button>
            </div>

            {teamLogin && (
              <div className="vote-member-picker">
                <strong>{teamLogin.team_name}</strong>
                <p>Избери своето име, за да гласуваш като участник.</p>
                <select
                  value={selectedMemberId}
                  onChange={(event) => setSelectedMemberId(event.target.value)}
                >
                  <option value="">Избери име...</option>
                  {teamLogin.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
                <button className="register-main-btn" onClick={continueAsParticipant}>
                  Продължи
                </button>
              </div>
            )}

            {status && <div className="vote-message">{status}</div>}
          </section>
        ) : (
          <>
            <section className="vote-user-strip">
              <div>
                <span>Гласуваш като</span>
                <strong>{identity.name}</strong>
                <small>
                  {roleLabels[identity.role] || identity.role} · {groupLabels[identity.group]}
                </small>
              </div>
              <div className={`vote-live-pill ${isOpen ? "is-open" : "is-waiting"}`}>
                <span />
                {isOpen ? "Гласуването е отворено" : "Изчакване"}
              </div>
            </section>

            {!currentTeam || !session?.session ? (
              <section className="vote-waiting-card">
                <span>🎭</span>
                <h1>Изчакваме следващото изпълнение</h1>
                <p>Остави страницата отворена — тя ще се обнови автоматично.</p>
              </section>
            ) : (
              <section className="vote-performance-card">
                <div className="vote-performance-head">
                  <div className="vote-team-photo">
                    {currentTeam.image_url ? (
                      <img src={currentTeam.image_url} alt={currentTeam.team_name} />
                    ) : (
                      <span>{currentTeam.team_name.slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <p className="vote-eyebrow">Кръг {session.round_number}</p>
                    <h1>{currentTeam.team_name}</h1>
                    <p className="vote-song-title">
                      {currentTeam.performance_title}
                      {currentTeam.performance_original_artist && (
                        <span> · {currentTeam.performance_original_artist}</span>
                      )}
                    </p>
                  </div>
                </div>

                {!isOpen ? (
                  <div className="vote-waiting-inline">
                    <span>{session.phase === "jury" ? "🎙️" : "⏳"}</span>
                    <div>
                      <strong>
                        {session.phase === "jury"
                          ? "Нека първо чуем журито"
                          : session.phase === "voting_closed"
                          ? "Гласуването приключи"
                          : "Гласуването още не е отворено"}
                      </strong>
                      <p>Формата ще се появи автоматично, когато е време.</p>
                    </div>
                  </div>
                ) : eligibility === null ? (
                  <div className="vote-waiting-inline">
                    <span>🔎</span>
                    <div>
                      <strong>Проверяваме гласа ти</strong>
                      <p>Само момент...</p>
                    </div>
                  </div>
                ) : eligibility.has_voted ? (
                  <div className="vote-success-card">
                    <span>✅</span>
                    <h2>Гласът ти е записан</h2>
                    <p>Благодарим! Изчакай следващото изпълнение.</p>
                  </div>
                ) : eligibility && !eligibility.can_vote ? (
                  <div className="vote-blocked-card">
                    <span>🔒</span>
                    <h2>Този път не гласуваш</h2>
                    <p>{eligibility.reason || "Нямаш право да гласуваш за това изпълнение."}</p>
                  </div>
                ) : (
                  <div className="vote-form-area">
                    <div className="vote-form-heading">
                      <div>
                        <p className="vote-eyebrow">5 равни критерия</p>
                        <h2>Дай оценка от 1 до 10</h2>
                      </div>
                      <div className="vote-average">
                        <span>Твоята средна</span>
                        <strong>{averageScore === null ? "—" : averageScore.toFixed(1)}</strong>
                      </div>
                    </div>

                    <div className="vote-criteria-list">
                      {criteria.map((criterion) => (
                        <div className="vote-criterion" key={criterion.key}>
                          <div className="vote-criterion-head">
                            <span>{criterion.icon}</span>
                            <div>
                              <strong>{criterion.label}</strong>
                              <small>{criterion.hint}</small>
                            </div>
                            <b>{scores[criterion.key] || "—"}</b>
                          </div>
                          <div className="vote-score-grid">
                            {Array.from({ length: 10 }, (_, index) => index + 1).map(
                              (value) => (
                                <button
                                  type="button"
                                  key={value}
                                  className={scores[criterion.key] === value ? "is-selected" : ""}
                                  onClick={() =>
                                    setScores((current) => ({
                                      ...current,
                                      [criterion.key]: value,
                                    }))
                                  }
                                >
                                  {value}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <button
                      className="vote-submit-btn"
                      onClick={submitVote}
                      disabled={submitting || averageScore === null}
                    >
                      {submitting ? "Изпращане..." : "Изпрати гласа"}
                    </button>
                  </div>
                )}

                {status && <div className="vote-message">{status}</div>}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
