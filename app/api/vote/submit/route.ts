import { NextResponse } from "next/server";
import {
  resolveVoteIdentity,
  type VoteIdentityKind,
} from "../../../../lib/votingServer";

export const dynamic = "force-dynamic";

const scoreKeys = [
  "vocal_score",
  "imitation_score",
  "stage_score",
  "costume_score",
  "fun_score",
] as const;

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      pin?: string;
      kind?: VoteIdentityKind;
      id?: string;
      session_id?: string;
      scores?: Record<string, number>;
    };

    const identity = await resolveVoteIdentity({
      pin: String(body.pin || ""),
      kind: body.kind === "participant" ? "participant" : "voter",
      id: String(body.id || ""),
    });

    const sessionId = String(body.session_id || "");
    const scores = body.scores || {};

    for (const key of scoreKeys) {
      const value = Number(scores[key]);
      if (!Number.isInteger(value) || value < 1 || value > 10) {
        return NextResponse.json(
          { error: "Всички пет оценки трябва да са цели числа от 1 до 10." },
          { status: 400 }
        );
      }
    }

    const [sessionResult, settingsResult] = await Promise.all([
      identity.supabase
        .from("voting_sessions")
        .select("id, team_id, status")
        .eq("id", sessionId)
        .maybeSingle(),
      identity.supabase
        .from("app_settings")
        .select("voting_open")
        .eq("id", 1)
        .single(),
    ]);

    if (sessionResult.error) throw sessionResult.error;
    if (settingsResult.error) throw settingsResult.error;

    const session = sessionResult.data;
    if (!session || session.status !== "open" || !settingsResult.data.voting_open) {
      return NextResponse.json(
        { error: "Гласуването вече е затворено." },
        { status: 409 }
      );
    }

    if (identity.group === "participant") {
      if (!identity.teamId) {
        return NextResponse.json(
          { error: "Профилът ти не е свързан с отбор." },
          { status: 403 }
        );
      }

      if (identity.teamId === session.team_id) {
        return NextResponse.json(
          { error: "Не можеш да гласуваш за собствения си отбор." },
          { status: 403 }
        );
      }
    }

    const payload = {
      session_id: session.id,
      voter_id: identity.kind === "voter" ? identity.id : null,
      team_member_id:
        identity.kind === "participant" ? identity.id : null,
      voter_group: identity.group,
      vocal_score: Number(scores.vocal_score),
      imitation_score: Number(scores.imitation_score),
      stage_score: Number(scores.stage_score),
      costume_score: Number(scores.costume_score),
      fun_score: Number(scores.fun_score),
    };

    const { error } = await identity.supabase
      .from("performance_votes")
      .insert(payload);

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Вече си гласувал за това изпълнение." },
          { status: 409 }
        );
      }

      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешно изпращане на гласа.",
      },
      { status: 400 }
    );
  }
}
