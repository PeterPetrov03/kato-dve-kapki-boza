"use client";

import Link from "next/link";
import { ChangeEvent, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

type Team = {
  id: string;
  team_name: string;
  team_type: string;
  performance_title: string;
  performance_original_artist: string | null;
  image_url: string | null;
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
  const [uploading, setUploading] = useState(false);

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

    setTeam(teamData as Team);
    setMembers(memberData || []);
    setLoading(false);
  }

  async function uploadPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !team) return;

    setUploading(true);
    setStatus("");

    const formData = new FormData();
    formData.append("team_id", team.id);
    formData.append("pin", pin.trim());
    formData.append("file", file);

    try {
      const response = await fetch("/api/account/avatar", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();

      if (!response.ok) {
        setStatus(result.error || "Грешка при качването на снимката.");
        return;
      }

      setTeam({ ...team, image_url: result.image_url });
      setStatus("Снимката е обновена успешно.");
    } catch {
      setStatus("Неуспешна връзка при качването на снимката.");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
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

              {status && <p className="account-status">{status}</p>}
            </div>
          </section>
        ) : (
          <section className="register-panel">
            <div className="account-profile-header">
              <div className="account-photo-wrap">
                {team.image_url ? (
                  <img src={team.image_url} alt={team.team_name} />
                ) : (
                  <div className="account-photo-fallback">
                    {team.team_name.slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="register-header account-heading">
                <h1>{team.team_name}</h1>
                <p>Профил на отбора</p>

                <label className="account-upload-btn">
                  {uploading ? "Качване..." : team.image_url ? "Смени снимката" : "Качи снимка"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={uploadPhoto}
                    disabled={uploading}
                  />
                </label>
                <span className="account-upload-help">JPG, PNG или WEBP до 5 MB</span>
              </div>
            </div>

            {status && <p className="account-status">{status}</p>}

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
