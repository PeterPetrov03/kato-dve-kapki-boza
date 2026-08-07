"use client";

import Link from "next/link";
import { useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

export default function TeamRegisterPage() {
  const [status, setStatus] = useState("");
  const [imageName, setImageName] = useState("");

  async function handleSubmit(formData: FormData) {
    setStatus("Записване...");

    const teamName = String(formData.get("team_name") || "").trim();
    const teamType = String(formData.get("team_type") || "solo");
    const performanceTitle = String(
      formData.get("performance_title") || "",
    ).trim();
    const originalArtist = String(
      formData.get("performance_original_artist") || "",
    ).trim();
    const membersRaw = String(formData.get("members") || "");
    const pin = String(formData.get("pin") || "").trim();
    const image = formData.get("image");

    const { data: team, error } = await supabase
      .from("teams")
      .insert({
        team_name: teamName,
        team_type: teamType,
        performance_title: performanceTitle,
        performance_original_artist: originalArtist || null,
        pin,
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
      const { error: memberError } = await supabase
        .from("team_members")
        .insert(members);

      if (memberError) {
        setStatus(
          `Отборът е записан, но има грешка при участниците: ${memberError.message}`,
        );
        return;
      }
    }

    if (image instanceof File && image.size > 0) {
      setStatus("Отборът е записан. Качване на снимката...");

      const uploadData = new FormData();
      uploadData.append("team_id", team.id);
      uploadData.append("pin", pin);
      uploadData.append("file", image);

      try {
        const response = await fetch("/api/account/avatar", {
          method: "POST",
          body: uploadData,
        });

        const result = await response.json();

        if (!response.ok) {
          setStatus(
            `Отборът е записан, но снимката не се качи: ${
              result.error || "Неизвестна грешка."
            } Може да я добавите по-късно от профила на отбора.`,
          );
          return;
        }
      } catch {
        setStatus(
          "Отборът е записан, но снимката не се качи. Може да я добавите по-късно от профила на отбора.",
        );
        return;
      }
    }

    setStatus(
      image instanceof File && image.size > 0
        ? "Готово! Отборът и снимката са записани."
        : "Готово! Отборът е записан.",
    );
  }

  return (
    <main className="container">
      <nav className="nav">
        <Link href="/register" className="logo">
          ← Назад
        </Link>
      </nav>

      <div className="card">
        <h2>Записване на изпълнител/отбор</h2>

        <form action={handleSubmit} className="form">
          <label>
            Име на отбора
            <input name="team_name" required />
          </label>

          <label>
            Тип участие
            <select name="team_type" required>
              <option value="solo">Соло</option>
              <option value="duet">Дует</option>
              <option value="trio">Трио</option>
              <option value="group">Група</option>
            </select>
          </label>

          <label>
            Имена на участниците
            <textarea
              name="members"
              placeholder="Всяко име на нов ред"
              required
            />
          </label>

          <label>
            Какво ще представят / име на песен
            <input name="performance_title" required />
          </label>

          <label>
            Оригинален изпълнител / образ
            <input name="performance_original_artist" />
          </label>

          <label>
            PIN код за отбора
            <input name="pin" required minLength={4} />
          </label>

          <div>
            <span style={{ display: "block", marginBottom: 8, fontWeight: 700 }}>
              Снимка на изпълнителя/отбора
            </span>

            <label className="account-upload-btn">
              📷 {imageName ? "Смени снимката" : "Избери снимка"}
              <input
                type="file"
                name="image"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) =>
                  setImageName(event.target.files?.[0]?.name || "")
                }
              />
            </label>

            <span className="account-upload-help">
              {imageName
                ? `Избрана: ${imageName}`
                : "JPG, PNG или WEBP до 5 MB · по желание"}
            </span>
          </div>

          <button className="btn" type="submit">
            Запиши отбора
          </button>

          {status && <p>{status}</p>}
        </form>
      </div>
    </main>
  );
}
