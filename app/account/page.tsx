"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Team = {
  id: string;
  team_name: string;
  team_type: string;
  performance_title: string;
  performance_original_artist: string | null;
  pin: string;
};

type Member = {
  id: string;
  name: string;
};

export default function AccountPage() {
  const [pin, setPin] = useState("");
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    setLoading(true);
    setStatus("");

    const { data: teamData, error } = await supabase
      .from("teams")
      .select("*")
      .eq("pin", pin.trim())
      .single();

    if (error || !teamData) {
      setStatus("Невалиден PIN код.");
      setTeam(null);
      setMembers([]);
      setLoading(false);
      return;
    }

    const { data: memberData } = await supabase
      .from("team_members")
      .select("id, name")
      .eq("team_id", teamData.id)
      .order("created_at", { ascending: true });

    setTeam(teamData);
    setMembers(memberData || []);
    setLoading(false);
  }

  function logout() {
    setTeam(null);
    setMembers([]);
    setPin("");
    setStatus("");
  }

  return (
    <main className="register-page">
      <div className="register-shell">
        <Link href="/" className="register-back">
          ← Начало
        </Link>

        {!team ? (
          <section className="register-panel">
            <div className="register-header">
              <h1>Моят акаунт</h1>
              <p>Въведи PIN кода на отбора, за да видиш профила си.</p>
            </div>

            <div className="form" style={{ maxWidth: 520 }}>
              <label>
                PIN код
                <input
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Например: 1234"
                />
              </label>

              <button className="register-main-btn" onClick={login}>
                {loading ? "Зареждане..." : "Влез"}
              </button>

              {status && <p style={{ color: "#b91c1c" }}>{status}</p>}
            </div>
          </section>
        ) : (
          <section className="register-panel">
            <div className="register-header">
              <h1>{team.team_name}</h1>
              <p>Профил на отбора</p>
            </div>

            <div className="grid two">
              <div className="card">
                <h2>Изпълнение</h2>
                <p>
                  <strong>Песен:</strong> {team.performance_title}
                </p>
                <p>
                  <strong>Оригинален изпълнител:</strong>{" "}
                  {team.performance_original_artist || "Не е посочен"}
                </p>
                <p>
                  <strong>Тип:</strong> {team.team_type}
                </p>
              </div>

              <div className="card">
                <h2>Участници</h2>

                {members.length === 0 ? (
                  <p>Няма добавени участници.</p>
                ) : (
                  <ul>
                    {members.map((member) => (
                      <li key={member.id}>{member.name}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <button className="register-main-btn" onClick={logout}>
              Изход
            </button>
          </section>
        )}
      </div>
    </main>
  );
}