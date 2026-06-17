"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function TeamRegisterPage() {
  const [status, setStatus] = useState("");

  async function handleSubmit(formData: FormData) {
    setStatus("Записване...");
    const teamName = String(formData.get("team_name") || "");
    const teamType = String(formData.get("team_type") || "solo");
    const performanceTitle = String(formData.get("performance_title") || "");
    const originalArtist = String(formData.get("performance_original_artist") || "");
    const membersRaw = String(formData.get("members") || "");
    const pin = String(formData.get("pin") || "");

    const { data: team, error } = await supabase
      .from("teams")
      .insert({
        team_name: teamName,
        team_type: teamType,
        performance_title: performanceTitle,
        performance_original_artist: originalArtist,
        pin
      })
      .select()
      .single();

    if (error || !team) {
      setStatus(error?.message || "Грешка при записването.");
      return;
    }

    const members = membersRaw
      .split("\n")
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ team_id: team.id, name }));

    if (members.length > 0) {
      const { error: memberError } = await supabase.from("team_members").insert(members);
      if (memberError) {
        setStatus(memberError.message);
        return;
      }
    }

    setStatus("Готово! Отборът е записан.");
  }

  return (
    <main className="container">
      <nav className="nav"><Link href="/register" className="logo">← Назад</Link></nav>
      <div className="card">
        <h2>Записване на изпълнител/отбор</h2>
        <form action={handleSubmit} className="form">
          <label>Име на отбора<input name="team_name" required /></label>
          <label>Тип участие
            <select name="team_type" required>
              <option value="solo">Соло</option>
              <option value="duet">Дует</option>
              <option value="trio">Трио</option>
              <option value="group">Група</option>
            </select>
          </label>
          <label>Имена на участниците<textarea name="members" placeholder="Всяко име на нов ред" required /></label>
          <label>Какво ще представят / име на песен<input name="performance_title" required /></label>
          <label>Оригинален изпълнител / образ<input name="performance_original_artist" /></label>
          <label>PIN код за отбора<input name="pin" required minLength={4} /></label>
          <p className="notice">Снимка ще добавим във версия 1.1, чрез Supabase Storage.</p>
          <button className="btn" type="submit">Запиши отбора</button>
          {status && <p>{status}</p>}
        </form>
      </div>
    </main>
  );
}
