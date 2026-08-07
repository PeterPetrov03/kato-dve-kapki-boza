import { NextResponse } from "next/server";
import {
  getAdminSupabase,
  isAdminAuthenticated,
} from "../../../../lib/adminServer";

const editableSettings = ["registration_open", "voting_open"] as const;
type EditableSetting = (typeof editableSettings)[number];

function isEditableSetting(value: string): value is EditableSetting {
  return editableSettings.includes(value as EditableSetting);
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Нямаш достъп." }, { status: 401 });
    }

    const supabase = getAdminSupabase();

    const [settingsResult, presentationResult, teamsResult, votersResult] = await Promise.all([
      supabase.from("app_settings").select("*").eq("id", 1).single(),
      supabase
        .from("presentation_settings")
        .select("*")
        .eq("id", 1)
        .single(),
      supabase
        .from("teams")
        .select(
          "id, team_name, team_type, performance_title, performance_original_artist, image_url, pin, created_at"
        )
        .order("created_at", { ascending: true }),
      supabase
        .from("voters")
        .select("id, name, role, pin, created_at")
        .order("created_at", { ascending: true }),
    ]);

    const firstError =
      settingsResult.error ||
      presentationResult.error ||
      teamsResult.error ||
      votersResult.error;

    if (firstError) {
      return NextResponse.json(
        { error: firstError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      settings: settingsResult.data,
      presentation: presentationResult.data,
      teams: teamsResult.data || [],
      voters: votersResult.data || [],
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Възникна грешка при зареждането.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Нямаш достъп." }, { status: 401 });
    }

    const body = (await request.json()) as {
      action?: string;
      key?: string;
      value?: boolean;
      entity?: string;
      id?: string;
      pin?: string;
      presentation?: {
        is_visible?: boolean;
        status?: string;
        team_id?: string | null;
        round_number?: number;
        song_title?: string | null;
        original_artist?: string | null;
      };
    };

    const supabase = getAdminSupabase();

    if (body.action === "setting") {
      const key = String(body.key || "");

      if (!isEditableSetting(key) || typeof body.value !== "boolean") {
        return NextResponse.json(
          { error: "Невалидна настройка." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("app_settings")
        .update({
          [key]: body.value,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, settings: data });
    }

    if (body.action === "presentation") {
      const presentation = body.presentation;

      if (!presentation) {
        return NextResponse.json(
          { error: "Липсват данни за презентационния екран." },
          { status: 400 }
        );
      }

      const status = String(presentation.status || "");
      const roundNumber = Number(presentation.round_number);

      if (!["up_next", "on_stage", "jury", "voting", "voting_closed", "break"].includes(status)) {
        return NextResponse.json(
          { error: "Невалиден статус на презентационния екран." },
          { status: 400 }
        );
      }

      if (![1, 2].includes(roundNumber)) {
        return NextResponse.json(
          { error: "Невалиден кръг." },
          { status: 400 }
        );
      }

      const { data, error } = await supabase
        .from("presentation_settings")
        .update({
          is_visible: Boolean(presentation.is_visible),
          status,
          team_id: presentation.team_id || null,
          round_number: roundNumber,
          song_title: presentation.song_title?.trim() || null,
          original_artist: presentation.original_artist?.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true, presentation: data });
    }

    if (body.action === "pin") {
      const entity = String(body.entity || "");
      const id = String(body.id || "");
      const pin = String(body.pin || "").trim();

      if (!id || !["team", "voter"].includes(entity)) {
        return NextResponse.json(
          { error: "Невалиден запис." },
          { status: 400 }
        );
      }

      if (pin.length < 4) {
        return NextResponse.json(
          { error: "PIN кодът трябва да е поне 4 символа." },
          { status: 400 }
        );
      }

      const table = entity === "team" ? "teams" : "voters";
      const { error } = await supabase.from(table).update({ pin }).eq("id", id);

      if (error) {
        const status = error.code === "23505" ? 409 : 500;
        const message =
          error.code === "23505"
            ? "Този PIN код вече се използва. Избери друг."
            : error.message;

        return NextResponse.json({ error: message }, { status });
      }

      return NextResponse.json({ success: true, pin });
    }

    return NextResponse.json(
      { error: "Невалидно действие." },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Възникна грешка при запазването.",
      },
      { status: 500 }
    );
  }
}
