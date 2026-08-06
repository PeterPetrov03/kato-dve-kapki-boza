"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

const roleLabels = {
  judge: "Жури",
  host: "Водещ",
  audience: "Публика",
  stage_worker: "Сценичен работник",
  technical_team: "Технически екип",
  makeup_costume: "Гримьор / костюмар",
  paid_dancer: "Платен танцьор",
  musician: "Музикант",
  vocal_coach: "Вокал коуч",
} as const;

type RegistrationRole = keyof typeof roleLabels;

function isRegistrationRole(value: string): value is RegistrationRole {
  return value in roleLabels;
}

export default function VoterRegisterForm() {
  const searchParams = useSearchParams();
  const requestedRole = searchParams.get("role") || "audience";
  const initialRole: RegistrationRole = isRegistrationRole(requestedRole)
    ? requestedRole
    : "audience";

  const [status, setStatus] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    if (submitting) return;

    setSubmitting(true);
    setStatus("Записване...");

    const name = String(formData.get("name") || "").trim();
    const roleValue = String(formData.get("role") || initialRole);
    const role: RegistrationRole = isRegistrationRole(roleValue)
      ? roleValue
      : initialRole;
    const pin = String(formData.get("pin") || "").trim();

    if (!name || !pin) {
      setStatus("Името и PIN кодът са задължителни.");
      setSubmitting(false);
      return;
    }

    const { error } = await supabase.from("voters").insert({ name, role, pin });

    setStatus(error ? error.message : "Готово! Регистрацията е приета.");
    setSubmitting(false);
  }

  return (
    <main className="container">
      <nav className="nav">
        <Link href="/register" className="logo">
          ← Назад
        </Link>
      </nav>

      <div className="card">
        <h2>Записване като {roleLabels[initialRole]}</h2>

        <form action={handleSubmit} className="form">
          <input type="hidden" name="role" value={initialRole} />

          <label>
            Име
            <input name="name" required />
          </label>

          <label>
            PIN код
            <input name="pin" required minLength={4} />
          </label>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? "Записване..." : "Запиши ме"}
          </button>

          {status && <p>{status}</p>}
        </form>
      </div>
    </main>
  );
}
