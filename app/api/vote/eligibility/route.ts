import { NextResponse } from "next/server";
import {
  resolveVoteIdentity,
  type VoteIdentityKind,
} from "../../../../lib/votingServer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      pin?: string;
      kind?: VoteIdentityKind;
      id?: string;
      session_id?: string;
    };

    const sessionId = String(body.session_id || "");
    const identity = await resolveVoteIdentity({
      pin: String(body.pin || ""),
      kind: body.kind === "participant" ? "participant" : "voter",
      id: String(body.id || ""),
    });

    const { data: session, error: sessionError } = await identity.supabase
      .from("voting_sessions")
      .select("id, team_id, status")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError) throw sessionError;
    if (!session) {
      return NextResponse.json(
        { can_vote: false, has_voted: false, reason: "Гласуването вече не е активно." },
        { status: 404 }
      );
    }

    if (identity.group === "participant") {
      if (!identity.teamId) {
        return NextResponse.json({
          can_vote: false,
          has_voted: false,
          reason: "Профилът ти не е свързан с отбор. Обърни се към администратор.",
        });
      }

      if (identity.teamId === session.team_id) {
        return NextResponse.json({
          can_vote: false,
          has_voted: false,
          reason: "Твоят отбор е на сцената — не можеш да гласуваш за собственото си изпълнение.",
        });
      }
    }

    const identityColumn =
      identity.kind === "participant" ? "team_member_id" : "voter_id";

    const { data: existingVote, error: voteError } = await identity.supabase
      .from("performance_votes")
      .select("id")
      .eq("session_id", session.id)
      .eq(identityColumn, identity.id)
      .maybeSingle();

    if (voteError) throw voteError;

    if (existingVote) {
      return NextResponse.json({
        can_vote: false,
        has_voted: true,
        reason: "Гласът ти за това изпълнение вече е записан.",
      });
    }

    return NextResponse.json({
      can_vote: session.status === "open",
      has_voted: false,
      reason:
        session.status === "open"
          ? null
          : "Изчакай администраторът да отвори гласуването.",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешна проверка на правото за гласуване.",
      },
      { status: 400 }
    );
  }
}
