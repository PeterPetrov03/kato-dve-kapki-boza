"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Team = { id: string; team_name: string; performance_title: string };
type Voter = { id: string; name: string; role: string };

const votingRoles = new Set(["judge", "participant", "audience"]);

const roleLabels: Record<string, string> = {
  judge: "Жури",
  participant: "Участник",
  audience: "Публика",
};

export default function VotePage() {
  const [pin, setPin] = useState("");
  const [voter, setVoter] = useState<Voter | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    supabase
      .from("teams")
      .select("id, team_name, performance_title")
      .then(({ data }) => setTeams(data || []));
  }, []);

  async function login() {
    const { data, error } = await supabase
      .from("voters")
      .select("id, name, role")
      .eq("pin", pin.trim())
      .single();

    if (error || !data) {
      setStatus("Няма намерен гласуващ с този PIN.");
      return;
    }

    if (!votingRoles.has(data.role)) {
      setVoter(null);
      setStatus("Тази роля няма право да гласува.");
      return;
    }

    setVoter(data);
    setStatus("");
  }

  async function submitVote(formData: FormData) {
    if (!voter) return;

    const payload = {
      voter_id: voter.id,
      team_id: selectedTeam,
      vocal_score: Number(formData.get("vocal_score")),
      imitation_score: Number(formData.get("imitation_score")),
      stage_score: Number(formData.get("stage_score")),
      costume_score: Number(formData.get("costume_score")),
      fun_score: Number(formData.get("fun_score")),
    };

    const { error } = await supabase.from("votes").insert(payload);
    setStatus(error ? error.message : "Гласът е записан!");
  }

  return (
    <main className="container">
      <nav className="nav">
        <Link href="/" className="logo">
          ← Начало
        </Link>
      </nav>

      <div className="card">
        <h2>Гласуване</h2>

        {!voter ? (
          <div className="form">
            <label>
              Въведи PIN
              <input value={pin} onChange={(e) => setPin(e.target.value)} />
            </label>
            <button className="btn" onClick={login}>
              Влез
            </button>
            {status && <p>{status}</p>}
          </div>
        ) : (
          <form action={submitVote} className="form">
            <p>
              Гласуваш като: <strong>{voter.name}</strong> —{" "}
              {roleLabels[voter.role] || voter.role}
            </p>

            <label>
              Избери отбор
              <select
                value={selectedTeam}
                onChange={(e) => setSelectedTeam(e.target.value)}
                required
              >
                <option value="">Избери...</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.team_name} — {team.performance_title}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid two">
              <label>
                Вокал
                <input name="vocal_score" type="number" min="1" max="10" required />
              </label>
              <label>
                Имитация
                <input name="imitation_score" type="number" min="1" max="10" required />
              </label>
              <label>
                Сцена
                <input name="stage_score" type="number" min="1" max="10" required />
              </label>
              <label>
                Костюм
                <input name="costume_score" type="number" min="1" max="10" required />
              </label>
              <label>
                Забавление
                <input name="fun_score" type="number" min="1" max="10" required />
              </label>
            </div>

            <button className="btn" type="submit">
              Изпрати глас
            </button>
            {status && <p>{status}</p>}
          </form>
        )}
      </div>
    </main>
  );
}
