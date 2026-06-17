"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { supabase } from "../../../lib/supabaseClient";

const roleLabels: Record<string, string> = {
  judge: "Жури",
  participant: "Участник",
  audience: "Публика",
};

export default function VoterRegisterForm() {
  const searchParams = useSearchParams();
  const initialRole = searchParams.get("role") || "audience";
  const [status, setStatus] = useState("");

  async function handleSubmit(formData: FormData) {
    setStatus("Записване...");

    const name = String(formData.get("name") || "");
    const role = String(formData.get("role") || initialRole);
    const pin = String(formData.get("pin") || "");

    const { error } = await supabase
      .from("voters")
      .insert({ name, role, pin });

    setStatus(error ? error.message : "Готово! Регистрацията е приета.");
  }

  return (
    <main className="container">
      <nav className="nav">
        <Link href="/register" className="logo">
          ← Назад
        </Link>
      </nav>

      <div className="card">
        <h2>
          Записване като {roleLabels[initialRole] || "гласуващ"}
        </h2>

        <form action={handleSubmit} className="form">
          <input
            type="hidden"
            name="role"
            value={initialRole}
          />

          <label>
            Име
            <input name="name" required />
          </label>

          <label>
            PIN код
            <input
              name="pin"
              required
              minLength={4}
            />
          </label>

          <button className="btn" type="submit">
            Запиши ме
          </button>

          {status && <p>{status}</p>}
        </form>
      </div>
    </main>
  );
}