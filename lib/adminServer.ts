import { createHash, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";

export const ADMIN_COOKIE_NAME = "kdb_admin_session";

function getRequiredEnvironmentVariable(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Липсва environment variable: ${name}`);
  }

  return value;
}

function hashValue(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function valuesMatch(first: string, second: string) {
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);

  if (firstBuffer.length !== secondBuffer.length) {
    return false;
  }

  return timingSafeEqual(firstBuffer, secondBuffer);
}

export function isCorrectAdminPassword(password: string) {
  const configuredPassword = getRequiredEnvironmentVariable("ADMIN_PASSWORD");
  return valuesMatch(hashValue(password), hashValue(configuredPassword));
}

export function getAdminSessionValue() {
  const configuredPassword = getRequiredEnvironmentVariable("ADMIN_PASSWORD");
  return hashValue(`kato-dve-kapki-boza:${configuredPassword}`);
}

export async function isAdminAuthenticated() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  if (!sessionCookie) {
    return false;
  }

  return valuesMatch(sessionCookie, getAdminSessionValue());
}

export function getAdminSupabase() {
  const supabaseUrl = getRequiredEnvironmentVariable(
    "NEXT_PUBLIC_SUPABASE_URL"
  );
  const serviceRoleKey = getRequiredEnvironmentVariable(
    "SUPABASE_SERVICE_ROLE_KEY"
  );

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
