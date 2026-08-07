import { NextResponse } from "next/server";
import {
  getAdminSupabase,
  isAdminAuthenticated,
} from "../../../../lib/adminServer";

export const dynamic = "force-dynamic";

type VotingAction = "jury" | "open" | "close" | "publish";
type VoteRow = {
  voter_group: "jury" | "participant" | "audience";
  vocal_score: number;
  imitation_score: number;
  stage_score: number;
  costume_score: number;
  fun_score: number;
};

function average(values: number[]) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function scoreVote(vote: VoteRow) {
  return (
    (Number(vote.vocal_score) +
      Number(vote.imitation_score) +
      Number(vote.stage_score) +
      Number(vote.costume_score) +
      Number(vote.fun_score)) /
    5
  );
}

async function buildVotingState(teamId?: string | null, roundNumber?: number) {
  const supabase = getAdminSupabase();

  let resolvedTeamId = teamId || null;
  let resolvedRoundNumber = roundNumber || 1;

  if (!resolvedTeamId) {
    const { data: presentation, error } = await supabase
      .from("presentation_settings")
      .select("team_id, round_number")
      .eq("id", 1)
      .single();

    if (error) throw error;
    resolvedTeamId = presentation.team_id || null;
    resolvedRoundNumber = Number(presentation.round_number || 1);
  }

  if (!resolvedTeamId) {
    return {
      session: null,
      eligible: { jury: 0, participant: 0, audience: 0 },
      voted: { jury: 0, participant: 0, audience: 0 },
      result: null,
    };
  }

  const [sessionResult, votersResult, membersResult] = await Promise.all([
    supabase
      .from("voting_sessions")
      .select("*")
      .eq("team_id", resolvedTeamId)
      .eq("round_number", resolvedRoundNumber)
      .maybeSingle(),
    supabase.from("voters").select("id, role, team_id"),
    supabase.from("team_members").select("id, team_id"),
  ]);

  if (sessionResult.error) throw sessionResult.error;
  if (votersResult.error) throw votersResult.error;
  if (membersResult.error) throw membersResult.error;

  const voters = votersResult.data || [];
  const members = membersResult.data || [];

  const eligible = {
    jury: voters.filter((voter) => voter.role === "judge").length,
    participant: members.filter((member) => member.team_id !== resolvedTeamId).length,
    audience: voters.filter(
      (voter) => voter.role !== "judge" && voter.role !== "participant"
    ).length,
  };

  const session = sessionResult.data;
  if (!session) {
    return {
      session: null,
      eligible,
      voted: { jury: 0, participant: 0, audience: 0 },
      result: null,
    };
  }

  const { data: voteRows, error: votesError } = await supabase
    .from("performance_votes")
    .select(
      "voter_group, vocal_score, imitation_score, stage_score, costume_score, fun_score"
    )
    .eq("session_id", session.id);

  if (votesError) throw votesError;

  const votes = (voteRows || []) as VoteRow[];
  const juryScores = votes.filter((vote) => vote.voter_group === "jury").map(scoreVote);
  const participantScores = votes
    .filter((vote) => vote.voter_group === "participant")
    .map(scoreVote);
  const audienceScores = votes
    .filter((vote) => vote.voter_group === "audience")
    .map(scoreVote);

  const juryAverage = average(juryScores);
  const participantAverage = average(participantScores);
  const audienceAverage = average(audienceScores);

  const contributions = {
    jury: juryAverage * 0.6,
    participant: participantAverage * 0.3,
    audience: audienceAverage * 0.1,
  };

  return {
    session,
    eligible,
    voted: {
      jury: juryScores.length,
      participant: participantScores.length,
      audience: audienceScores.length,
    },
    result: {
      jury_average: juryAverage,
      participant_average: participantAverage,
      audience_average: audienceAverage,
      jury_contribution: contributions.jury,
      participant_contribution: contributions.participant,
      audience_contribution: contributions.audience,
      total_score: contributions.jury + contributions.participant + contributions.audience,
      total_votes: votes.length,
    },
  };
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Нямаш достъп." }, { status: 401 });
    }

    return NextResponse.json(await buildVotingState(), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешно зареждане на гласуването.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Нямаш достъп." }, { status: 401 });
    }

    const body = (await request.json()) as {
      action?: VotingAction;
      team_id?: string;
      round_number?: number;
    };

    const action = body.action;
    const teamId = String(body.team_id || "");
    const roundNumber = Number(body.round_number);

    if (!action || !["jury", "open", "close", "publish"].includes(action)) {
      return NextResponse.json(
        { error: "Невалидно действие за гласуването." },
        { status: 400 }
      );
    }

    if (!teamId || ![1, 2].includes(roundNumber)) {
      return NextResponse.json(
        { error: "Избери отбор и кръг преди това действие." },
        { status: 400 }
      );
    }

    const supabase = getAdminSupabase();
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("id")
      .eq("id", teamId)
      .maybeSingle();

    if (teamError) throw teamError;
    if (!team) {
      return NextResponse.json({ error: "Отборът не е намерен." }, { status: 404 });
    }

    const { data: showState, error: showStateError } = await supabase
      .from("show_state")
      .select("round_one_finalized_at, round_two_started_at, final_reveal_started_at")
      .eq("id", 1)
      .single();
    if (showStateError) throw showStateError;

    let roundTwoFinalist: {
      selected_song_title: string | null;
      selected_song_artist: string | null;
    } | null = null;

    if (roundNumber === 1 && showState.round_one_finalized_at && action !== "publish") {
      return NextResponse.json(
        { error: "Рунд 1 вече е приключен и не може да бъде отворен отново." },
        { status: 409 }
      );
    }

    if (roundNumber === 2) {
      if (!showState.round_two_started_at) {
        return NextResponse.json(
          { error: "Рунд 2 още не е стартиран от финалния админ панел." },
          { status: 409 }
        );
      }

      if (showState.final_reveal_started_at) {
        return NextResponse.json(
          { error: "Финалното разкриване вече е започнало. Гласуването е заключено." },
          { status: 409 }
        );
      }

      const { data: finalist, error: finalistError } = await supabase
        .from("round_two_finalists")
        .select("selected_song_title, selected_song_artist")
        .eq("team_id", teamId)
        .maybeSingle();
      if (finalistError) throw finalistError;
      if (!finalist) {
        return NextResponse.json(
          { error: "Този отбор не е сред финалистите в Рунд 2." },
          { status: 409 }
        );
      }
      roundTwoFinalist = finalist;

      if (action === "publish") {
        return NextResponse.json(
          {
            error:
              "В Рунд 2 резултатите не се публикуват един по един. Те остават скрити до финалното разкриване.",
          },
          { status: 409 }
        );
      }
    }

    const now = new Date().toISOString();
    let session;

    if (action === "publish") {
      const currentState = await buildVotingState(teamId, roundNumber);

      if (!currentState.session) {
        return NextResponse.json(
          { error: "За този отбор още няма сесия за гласуване." },
          { status: 404 }
        );
      }

      if (currentState.session.status !== "closed") {
        return NextResponse.json(
          { error: "Първо затвори гласуването, преди да публикуваш резултата." },
          { status: 409 }
        );
      }

      if (!currentState.result || currentState.result.total_votes === 0) {
        return NextResponse.json(
          { error: "Няма записани гласове за публикуване." },
          { status: 409 }
        );
      }

      if (currentState.session.published_at) {
        return NextResponse.json({
          success: true,
          already_published: true,
          session: currentState.session,
          settings: (
            await supabase.from("app_settings").select("*").eq("id", 1).single()
          ).data,
          presentation: (
            await supabase
              .from("presentation_settings")
              .select("*")
              .eq("id", 1)
              .single()
          ).data,
          voting: currentState,
        });
      }

      const { data, error } = await supabase
        .from("voting_sessions")
        .update({ published_at: now, updated_at: now })
        .eq("team_id", teamId)
        .eq("round_number", roundNumber)
        .eq("status", "closed")
        .select("*")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return NextResponse.json(
          { error: "Не успях да публикувам резултата." },
          { status: 409 }
        );
      }
      session = data;
    } else if (action === "close") {
      const { data, error } = await supabase
        .from("voting_sessions")
        .update({ status: "closed", closed_at: now, updated_at: now })
        .eq("team_id", teamId)
        .eq("round_number", roundNumber)
        .eq("status", "open")
        .select("*")
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        return NextResponse.json(
          { error: "Няма отворено гласуване за този отбор." },
          { status: 404 }
        );
      }
      session = data;
    } else {
      const existingResult = await supabase
        .from("voting_sessions")
        .select("id, status, published_at")
        .eq("team_id", teamId)
        .eq("round_number", roundNumber)
        .maybeSingle();

      if (existingResult.error) throw existingResult.error;
      if (existingResult.data?.published_at) {
        return NextResponse.json(
          {
            error:
              "Резултатът за този отбор и кръг вече е публикуван и гласуването не може да бъде отворено отново.",
          },
          { status: 409 }
        );
      }

      if (existingResult.data?.status === "closed") {
        return NextResponse.json(
          {
            error:
              "Гласуването за този отбор вече е затворено и резултатът е заключен.",
          },
          { status: 409 }
        );
      }

      const sessionStatus = action === "jury" ? "jury" : "open";
      const sessionPayload = {
        team_id: teamId,
        round_number: roundNumber,
        status: sessionStatus,
        opened_at: action === "open" ? now : null,
        closed_at: null,
        published_at: null,
        updated_at: now,
      };

      const { data, error } = await supabase
        .from("voting_sessions")
        .upsert(sessionPayload, { onConflict: "team_id,round_number" })
        .select("*")
        .single();

      if (error) throw error;
      session = data;
    }

    const presentationStatus =
      action === "jury" ? "jury" : action === "open" ? "voting" : "voting_closed";

    const presentationUpdate: Record<string, unknown> = {
      is_visible: true,
      status: presentationStatus,
      team_id: teamId,
      round_number: roundNumber,
      reveal_place: null,
      reveal_score: null,
      updated_at: now,
    };

    if (roundNumber === 2 && roundTwoFinalist) {
      presentationUpdate.song_title = roundTwoFinalist.selected_song_title;
      presentationUpdate.original_artist = roundTwoFinalist.selected_song_artist;
    }

    const [settingsResult, presentationResult] = await Promise.all([
      supabase
        .from("app_settings")
        .update({ voting_open: action === "open", updated_at: now })
        .eq("id", 1)
        .select("*")
        .single(),
      supabase
        .from("presentation_settings")
        .update(presentationUpdate)
        .eq("id", 1)
        .select("*")
        .single(),
    ]);

    if (settingsResult.error) throw settingsResult.error;
    if (presentationResult.error) throw presentationResult.error;

    return NextResponse.json({
      success: true,
      session,
      settings: settingsResult.data,
      presentation: presentationResult.data,
      voting: await buildVotingState(teamId, roundNumber),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешно управление на гласуването.",
      },
      { status: 500 }
    );
  }
}
