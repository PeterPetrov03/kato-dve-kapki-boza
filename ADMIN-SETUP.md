# Настройка на защитения админ панел

Добави следните редове в `.env.local`:

```env
SUPABASE_SERVICE_ROLE_KEY=твоя_service_role_key
ADMIN_PASSWORD=твоята_админ_парола
```

`SUPABASE_SERVICE_ROLE_KEY` се намира в Supabase Dashboard → Project Settings → API Keys.
Този ключ е таен и не трябва да има `NEXT_PUBLIC_` отпред.

След това:

```bash
npm run dev
```

Отвори `http://localhost:3000/admin` и влез с паролата от `ADMIN_PASSWORD`.

Накрая пусни обновения `supabase/schema.sql` в Supabase SQL Editor. Той премахва публичната политика за промяна на настройките; админ действията вече минават през защитения server API.
