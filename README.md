# Като две капки боза

Лагерно мини-приложение за записване на изпълнители, жури, участници и публика + гласуване и класация.

## 1. Инсталация

```bash
npm install
npm run dev
```

Отвори:

```txt
http://localhost:3000
```

## 2. Supabase

1. Създай нов Supabase проект.
2. Отвори SQL Editor.
3. Копирай съдържанието от `supabase/schema.sql`.
4. Run.
5. Вземи `Project URL` и `anon public key` от Project Settings → API.
6. Създай `.env.local` файл:

```env
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

7. Рестартирай `npm run dev`.

## 3. Страници

- `/` — начална страница
- `/register` — избор на роля
- `/register/team` — записване на изпълнител/отбор
- `/register/voter?role=judge` — записване като жури
- `/register/voter?role=participant` — записване като участник
- `/register/voter?role=audience` — записване като публика
- `/performers` — публичен списък с изпълнители
- `/vote` — гласуване
- `/leaderboard` — класация
- `/admin` — админ dashboard

## 4. Следващи неща за версия 1.1

- Истински admin login
- Качване на снимки чрез Supabase Storage
- Бутон за отваряне/затваряне на записване
- Бутон за отваряне/затваряне на гласуване
- Скриване/показване на публичната класация
- Забрана изпълнител да гласува за своя отбор
- По-красива финална класация за прожектиране
