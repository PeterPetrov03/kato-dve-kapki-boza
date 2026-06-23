"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

export default function RegisterPage() {
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    const { data } = await supabase
      .from("app_settings")
      .select("registration_open")
      .eq("id", 1)
      .single();

    setRegistrationOpen(data?.registration_open ?? false);
  }

  if (registrationOpen === null) {
    return (
      <main className="register-page">
        <div className="register-shell">
          <div className="register-panel">
            <h1>Зареждане...</h1>
          </div>
        </div>
      </main>
    );
  }

  if (!registrationOpen) {
    return (
      <main className="register-page">
        <div className="register-shell">
          <Link href="/" className="register-back">
            ← Като две капки боза
          </Link>

          <div className="register-panel">
            <h1>Записването е затворено 🔒</h1>
            <p>
              Организаторите временно са затворили записването.
            </p>

            <Link href="/" className="register-main-btn">
              Обратно към началото
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="register-page">
      <div className="register-shell">
        <Link href="/" className="register-back">
          ← Като две капки боза
        </Link>

        <section className="register-panel">
          <div className="register-header">
            <h1>Как искаш да се запишеш?</h1>
            <p>
              Избери роля. След това ще попълниш само нужните полета за нея.
            </p>
          </div>

          <div className="register-role-grid">
            <Link href="/register/team" className="register-role-card">
              <div className="register-role-icon">🎤</div>

              <div>
                <h2>Изпълнител</h2>
                <p>Соло, дует, трио или група.</p>
              </div>

              <span>›</span>
            </Link>

            <Link href="/register/voter?role=judge" className="register-role-card">
              <div className="register-role-icon">⭐</div>

              <div>
                <h2>Жури</h2>
                <p>Глас с най-голяма тежест.</p>
              </div>

              <span>›</span>
            </Link>

            <Link
              href="/register/voter?role=participant"
              className="register-role-card"
            >
              <div className="register-role-icon">👥</div>

              <div>
                <h2>Участник</h2>
                <p>Гласуващ от лагера.</p>
              </div>

              <span>›</span>
            </Link>

            <Link
              href="/register/voter?role=audience"
              className="register-role-card"
            >
              <div className="register-role-icon">📣</div>

              <div>
                <h2>Публика</h2>
                <p>Най-лесното записване.</p>
              </div>

              <span>›</span>
            </Link>
          </div>
        </section>

        <section className="register-help-card">
          <div className="register-help-icon">i</div>

          <div>
            <strong>Не си сигурен коя роля е за теб?</strong>
            <p>
              Избери тази, която най-добре описва твоето участие. Винаги можеш
              да се свържеш с нас за помощ.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}