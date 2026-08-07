import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import {
  getAdminSupabase,
  isAdminAuthenticated,
} from "../../../../lib/adminServer";

export const dynamic = "force-dynamic";

type RoundTwoAction =
  | "finalize_round_one"
  | "choose_song"
  | "draw_next"
  | "reset_draw"
  | "start_round_two"
  | "set_performer"
  | "start_final_reveal"
  | "reveal_next"
  | "resolve_tie";

type FinalistRow = {
  id: string;
  team_id: string;
  placement: number;
  round_one_score: number | string | null;
  original_song_title: string | null;
  original_song_artist: string | null;
  selected_song_owner_team_id: string | null;
  selected_song_title: string | null;
  selected_song_artist: string | null;
  selected_at: string | null;
  performance_order: number | null;
  tie_break_priority: number | null;
};

type TeamRow = {
  id: string;
  team_name: string;
  performance_title: string;
  performance_original_artist: string | null;
  image_url: string | null;
  created_at?: string;
};

type SessionResultRow = {
  team_id: string;
  round_number: number;
  status: string;
  published_at: string | null;
  total_score: number | string;
  total_votes: number;
};

type RankedFinalist = {
  team_id: string;
  team_name: string;
  image_url: string | null;
  score: number;
  final_place: number;
  tie_break_priority: number;
};

function asNumber(value: number | string | null | undefined) {
  return Number(value || 0);
}

function canFinishSongSelection(
  finalists: FinalistRow[],
  chooser: FinalistRow,
  candidateSourceTeamId: string
) {
  const usedOwners = new Set(
    finalists
      .map((item) => item.selected_song_owner_team_id)
      .filter(Boolean) as string[]
  );
  usedOwners.add(candidateSourceTeamId);

  const pendingChoosers = finalists
    .filter(
      (item) =>
        item.placement >= 2 &&
        item.placement < chooser.placement &&
        !item.selected_song_owner_team_id
    )
    .sort((a, b) => b.placement - a.placement);

  function search(index: number, used: Set<string>): boolean {
    if (index >= pendingChoosers.length) return true;

    const pending = pendingChoosers[index];
    for (const source of finalists) {
      if (used.has(source.team_id) || source.team_id === pending.team_id) continue;

      const nextUsed = new Set(used);
      nextUsed.add(source.team_id);
      if (search(index + 1, nextUsed)) return true;
    }

    return false;
  }

  return search(0, usedOwners);
}


async function getShowState() {
  const supabase = getAdminSupabase();
  const { data, error } = await supabase
    .from("show_state")
    .select("*")
    .eq("id", 1)
    .single();

  if (error) throw error;
  return data;
}

async function getFinalRanking() {
  const supabase = getAdminSupabase();

  const [finalistsResult, teamsResult, scoresResult] = await Promise.all([
    supabase.from("round_two_finalists").select("*"),
    supabase
      .from("teams")
      .select("id, team_name, image_url, performance_title, performance_original_artist"),
    supabase
      .from("voting_session_results")
      .select("team_id, round_number, status, published_at, total_score, total_votes")
      .eq("round_number", 2)
      .eq("status", "closed"),
  ]);

  if (finalistsResult.error) throw finalistsResult.error;
  if (teamsResult.error) throw teamsResult.error;
  if (scoresResult.error) throw scoresResult.error;

  const finalists = (finalistsResult.data || []) as FinalistRow[];
  const teams = (teamsResult.data || []) as TeamRow[];
  const scores = (scoresResult.data || []) as SessionResultRow[];
  const teamMap = new Map(teams.map((team) => [team.id, team]));
  const scoreMap = new Map(scores.map((score) => [score.team_id, score]));

  const ranking = finalists
    .map((finalist) => {
      const team = teamMap.get(finalist.team_id);
      const scoreRow = scoreMap.get(finalist.team_id);

      return {
        team_id: finalist.team_id,
        team_name: team?.team_name || "Неизвестен отбор",
        image_url: team?.image_url || null,
        score: asNumber(scoreRow?.total_score),
        total_votes: Number(scoreRow?.total_votes || 0),
        status: scoreRow?.status || null,
        tie_break_priority: Number(finalist.tie_break_priority || 0),
        round_one_placement: finalist.placement,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.tie_break_priority !== a.tie_break_priority) {
        return b.tie_break_priority - a.tie_break_priority;
      }
      return a.round_one_placement - b.round_one_placement;
    });

  const ranked: RankedFinalist[] = ranking.map((item, index) => ({
    team_id: item.team_id,
    team_name: item.team_name,
    image_url: item.image_url,
    score: item.score,
    final_place: index + 1,
    tie_break_priority: item.tie_break_priority,
  }));

  const unresolvedTieGroups: Array<{
    score: number;
    teams: RankedFinalist[];
  }> = [];

  const byScore = new Map<number, RankedFinalist[]>();
  for (const item of ranked) {
    const group = byScore.get(item.score) || [];
    group.push(item);
    byScore.set(item.score, group);
  }

  for (const [score, group] of byScore) {
    if (group.length < 2) continue;

    const byPriority = new Map<number, RankedFinalist[]>();
    for (const item of group) {
      const priorityGroup = byPriority.get(item.tie_break_priority) || [];
      priorityGroup.push(item);
      byPriority.set(item.tie_break_priority, priorityGroup);
    }

    for (const priorityGroup of byPriority.values()) {
      if (priorityGroup.length > 1) {
        unresolvedTieGroups.push({ score, teams: priorityGroup });
      }
    }
  }

  return {
    ranking: ranked,
    unresolvedTieGroups,
    allHaveScores:
      finalists.length === 5 &&
      ranking.length === 5 &&
      ranking.every((item) => item.total_votes > 0 && item.status === "closed"),
  };
}

async function buildRoundTwoState() {
  const supabase = getAdminSupabase();

  const [
    showStateResult,
    teamsResult,
    roundOneResult,
    finalistsResult,
    roundTwoResult,
    presentationResult,
  ] = await Promise.all([
    supabase.from("show_state").select("*").eq("id", 1).single(),
    supabase
      .from("teams")
      .select(
        "id, team_name, performance_title, performance_original_artist, image_url, created_at"
      )
      .order("created_at", { ascending: true }),
    supabase
      .from("voting_session_results")
      .select("team_id, round_number, status, published_at, total_score, total_votes")
      .eq("round_number", 1)
      .eq("status", "closed")
      .not("published_at", "is", null),
    supabase.from("round_two_finalists").select("*").order("placement", { ascending: true }),
    supabase
      .from("voting_session_results")
      .select("team_id, round_number, status, published_at, total_score, total_votes")
      .eq("round_number", 2),
    supabase.from("presentation_settings").select("*").eq("id", 1).single(),
  ]);

  const firstError =
    showStateResult.error ||
    teamsResult.error ||
    roundOneResult.error ||
    finalistsResult.error ||
    roundTwoResult.error ||
    presentationResult.error;
  if (firstError) throw firstError;

  const teams = (teamsResult.data || []) as TeamRow[];
  const roundOneRows = (roundOneResult.data || []) as SessionResultRow[];
  const finalists = (finalistsResult.data || []) as FinalistRow[];
  const roundTwoRows = (roundTwoResult.data || []) as SessionResultRow[];

  const teamMap = new Map(teams.map((team) => [team.id, team]));
  const roundOneMap = new Map(roundOneRows.map((row) => [row.team_id, row]));
  const roundTwoMap = new Map(roundTwoRows.map((row) => [row.team_id, row]));

  const roundOneLeaderboard = teams
    .map((team) => ({
      team_id: team.id,
      team_name: team.team_name,
      image_url: team.image_url,
      performance_title: team.performance_title,
      performance_original_artist: team.performance_original_artist,
      total_score: asNumber(roundOneMap.get(team.id)?.total_score),
      total_votes: Number(roundOneMap.get(team.id)?.total_votes || 0),
      published: roundOneMap.has(team.id),
    }))
    .filter((row) => row.published)
    .sort((a, b) => b.total_score - a.total_score);

  const hydratedFinalists = finalists.map((finalist) => {
    const team = teamMap.get(finalist.team_id);
    const songOwner = finalist.selected_song_owner_team_id
      ? teamMap.get(finalist.selected_song_owner_team_id)
      : null;
    const roundTwo = roundTwoMap.get(finalist.team_id);

    return {
      ...finalist,
      round_one_score: asNumber(finalist.round_one_score),
      team_name: team?.team_name || "Неизвестен отбор",
      image_url: team?.image_url || null,
      song_owner_team_name: songOwner?.team_name || null,
      round_two_status: roundTwo?.status || null,
      round_two_score: asNumber(roundTwo?.total_score),
      round_two_votes: Number(roundTwo?.total_votes || 0),
    };
  });

  const songSelectionComplete =
    hydratedFinalists.length === 5 &&
    hydratedFinalists.every((finalist) => Boolean(finalist.selected_song_title));
  const drawComplete =
    hydratedFinalists.length === 5 &&
    hydratedFinalists.every((finalist) => Boolean(finalist.performance_order));
  const nextSongPlacement = [5, 4, 3, 2].find((placement) => {
    const finalist = hydratedFinalists.find((item) => item.placement === placement);
    return finalist && !finalist.selected_song_title;
  }) || null;

  const rankingState = await getFinalRanking();

  return {
    show_state: showStateResult.data,
    presentation: presentationResult.data,
    round_one: {
      total_teams: teams.length,
      published_count: roundOneRows.length,
      can_finalize:
        teams.length >= 5 && roundOneRows.length === teams.length && roundOneRows.length >= 5,
      leaderboard: roundOneLeaderboard,
    },
    finalists: hydratedFinalists,
    next_song_placement: nextSongPlacement,
    song_selection_complete: songSelectionComplete,
    draw_complete: drawComplete,
    round_two_complete: rankingState.allHaveScores,
    final_ranking: rankingState.ranking,
    unresolved_ties: rankingState.unresolvedTieGroups,
  };
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Нямаш достъп." }, { status: 401 });
    }

    return NextResponse.json(await buildRoundTwoState(), {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешно зареждане на Рунд 2.",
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
      action?: RoundTwoAction;
      team_id?: string;
      source_team_id?: string;
    };
    const action = body.action;

    if (
      !action ||
      ![
        "finalize_round_one",
        "choose_song",
        "draw_next",
        "reset_draw",
        "start_round_two",
        "set_performer",
        "start_final_reveal",
        "reveal_next",
        "resolve_tie",
      ].includes(action)
    ) {
      return NextResponse.json({ error: "Невалидно действие." }, { status: 400 });
    }

    const supabase = getAdminSupabase();
    const now = new Date().toISOString();
    const showState = await getShowState();

    if (action === "finalize_round_one") {
      if (showState.round_one_finalized_at) {
        return NextResponse.json({ success: true, state: await buildRoundTwoState() });
      }

      const state = await buildRoundTwoState();
      if (!state.round_one.can_finalize) {
        return NextResponse.json(
          {
            error:
              "Рунд 1 може да приключи чак когато всички отбори имат публикуван резултат. Нужни са поне 5 отбора.",
          },
          { status: 409 }
        );
      }

      const topFive = state.round_one.leaderboard.slice(0, 5);

      const { error: deleteSessionsError } = await supabase
        .from("voting_sessions")
        .delete()
        .eq("round_number", 2);
      if (deleteSessionsError) throw deleteSessionsError;

      const { error: deleteFinalistsError } = await supabase
        .from("round_two_finalists")
        .delete()
        .neq("id", "00000000-0000-0000-0000-000000000000");
      if (deleteFinalistsError) throw deleteFinalistsError;

      const finalistRows = topFive.map((team, index) => ({
        team_id: team.team_id,
        placement: index + 1,
        round_one_score: team.total_score,
        original_song_title: team.performance_title,
        original_song_artist: team.performance_original_artist || null,
        selected_song_owner_team_id: null,
        selected_song_title: null,
        selected_song_artist: null,
        selected_at: null,
        performance_order: null,
        tie_break_priority: 0,
      }));

      const { error: insertError } = await supabase
        .from("round_two_finalists")
        .insert(finalistRows);
      if (insertError) throw insertError;

      const { error: stateError } = await supabase
        .from("show_state")
        .update({
          round_one_finalized_at: now,
          round_two_started_at: null,
          final_reveal_started_at: null,
          final_reveal_step: 0,
          updated_at: now,
        })
        .eq("id", 1);
      if (stateError) throw stateError;

      await supabase
        .from("presentation_settings")
        .update({ reveal_place: null, reveal_score: null, updated_at: now })
        .eq("id", 1);
    }

    if (action === "choose_song") {
      if (!showState.round_one_finalized_at || showState.round_two_started_at) {
        return NextResponse.json(
          { error: "Песните се избират след края на Рунд 1 и преди старта на Рунд 2." },
          { status: 409 }
        );
      }

      const teamId = String(body.team_id || "");
      const sourceTeamId = String(body.source_team_id || "");
      if (!teamId || !sourceTeamId) {
        return NextResponse.json({ error: "Липсва отбор или песен." }, { status: 400 });
      }

      const { data: finalistsData, error: finalistsError } = await supabase
        .from("round_two_finalists")
        .select("*")
        .order("placement", { ascending: true });
      if (finalistsError) throw finalistsError;

      const finalists = (finalistsData || []) as FinalistRow[];
      const chooser = finalists.find((item) => item.team_id === teamId);
      const source = finalists.find((item) => item.team_id === sourceTeamId);

      if (!chooser || !source) {
        return NextResponse.json({ error: "Отборът не е сред финалистите." }, { status: 404 });
      }

      const nextPlacement = [5, 4, 3, 2].find((placement) => {
        const finalist = finalists.find((item) => item.placement === placement);
        return finalist && !finalist.selected_song_title;
      });

      if (!nextPlacement || chooser.placement !== nextPlacement) {
        return NextResponse.json(
          { error: `Сега избира отборът на ${nextPlacement || 1}-то място.` },
          { status: 409 }
        );
      }

      if (chooser.team_id === source.team_id) {
        return NextResponse.json(
          { error: "До последния автоматичен избор всеки трябва да избере чужда песен." },
          { status: 409 }
        );
      }

      if (
        finalists.some(
          (item) => item.selected_song_owner_team_id === source.team_id
        )
      ) {
        return NextResponse.json({ error: "Тази песен вече е избрана." }, { status: 409 });
      }

      if (!canFinishSongSelection(finalists, chooser, source.team_id)) {
        return NextResponse.json(
          {
            error:
              "Този избор би оставил следващ финалист само със собствената му песен. Избери друга песен.",
          },
          { status: 409 }
        );
      }

      const { error: updateError } = await supabase
        .from("round_two_finalists")
        .update({
          selected_song_owner_team_id: source.team_id,
          selected_song_title: source.original_song_title,
          selected_song_artist: source.original_song_artist,
          selected_at: now,
        })
        .eq("team_id", chooser.team_id);
      if (updateError) throw updateError;

      if (chooser.placement === 2) {
        const { data: refreshedData, error: refreshedError } = await supabase
          .from("round_two_finalists")
          .select("*")
          .order("placement", { ascending: true });
        if (refreshedError) throw refreshedError;

        const refreshed = (refreshedData || []) as FinalistRow[];
        const first = refreshed.find((item) => item.placement === 1);
        const usedOwners = new Set(
          refreshed
            .map((item) => item.selected_song_owner_team_id)
            .filter(Boolean) as string[]
        );
        const remainingSource = refreshed.find((item) => !usedOwners.has(item.team_id));

        if (first && remainingSource && !first.selected_song_title) {
          const { error: autoError } = await supabase
            .from("round_two_finalists")
            .update({
              selected_song_owner_team_id: remainingSource.team_id,
              selected_song_title: remainingSource.original_song_title,
              selected_song_artist: remainingSource.original_song_artist,
              selected_at: now,
            })
            .eq("team_id", first.team_id);
          if (autoError) throw autoError;
        }
      }
    }

    if (action === "draw_next") {
      if (!showState.round_one_finalized_at || showState.round_two_started_at) {
        return NextResponse.json(
          { error: "Жребият е достъпен само преди старта на Рунд 2." },
          { status: 409 }
        );
      }

      const { data: finalistsData, error } = await supabase
        .from("round_two_finalists")
        .select("*");
      if (error) throw error;
      const finalists = (finalistsData || []) as FinalistRow[];

      if (finalists.length !== 5 || finalists.some((item) => !item.selected_song_title)) {
        return NextResponse.json(
          { error: "Първо приключете избора на песни за всичките 5 финалиста." },
          { status: 409 }
        );
      }

      const remaining = finalists.filter((item) => !item.performance_order);
      if (remaining.length === 0) {
        return NextResponse.json({ success: true, state: await buildRoundTwoState() });
      }

      const nextOrder = finalists.filter((item) => item.performance_order).length + 1;
      const picked = remaining[randomInt(remaining.length)];
      const { error: updateError } = await supabase
        .from("round_two_finalists")
        .update({ performance_order: nextOrder })
        .eq("team_id", picked.team_id);
      if (updateError) throw updateError;
    }

    if (action === "reset_draw") {
      if (showState.round_two_started_at) {
        return NextResponse.json(
          { error: "Жребият не може да се нулира след старта на Рунд 2." },
          { status: 409 }
        );
      }

      const { error } = await supabase
        .from("round_two_finalists")
        .update({ performance_order: null })
        .not("performance_order", "is", null);
      if (error) throw error;
    }

    if (action === "start_round_two") {
      if (!showState.round_one_finalized_at) {
        return NextResponse.json({ error: "Първо приключи Рунд 1." }, { status: 409 });
      }
      if (showState.round_two_started_at) {
        return NextResponse.json({ success: true, state: await buildRoundTwoState() });
      }

      const state = await buildRoundTwoState();
      if (!state.song_selection_complete || !state.draw_complete) {
        return NextResponse.json(
          { error: "Първо приключете избора на песни и жребия." },
          { status: 409 }
        );
      }

      const firstPerformer = state.finalists.find((item) => item.performance_order === 1);
      if (!firstPerformer) {
        return NextResponse.json({ error: "Липсва първи отбор в жребия." }, { status: 409 });
      }

      const [stateUpdate, settingsUpdate, presentationUpdate] = await Promise.all([
        supabase
          .from("show_state")
          .update({
            round_two_started_at: now,
            final_reveal_started_at: null,
            final_reveal_step: 0,
            updated_at: now,
          })
          .eq("id", 1),
        supabase
          .from("app_settings")
          .update({ voting_open: false, updated_at: now })
          .eq("id", 1),
        supabase
          .from("presentation_settings")
          .update({
            is_visible: true,
            status: "up_next",
            team_id: firstPerformer.team_id,
            round_number: 2,
            song_title: firstPerformer.selected_song_title,
            original_artist: firstPerformer.selected_song_artist,
            reveal_place: null,
            reveal_score: null,
            updated_at: now,
          })
          .eq("id", 1),
      ]);

      if (stateUpdate.error) throw stateUpdate.error;
      if (settingsUpdate.error) throw settingsUpdate.error;
      if (presentationUpdate.error) throw presentationUpdate.error;
    }

    if (action === "set_performer") {
      if (!showState.round_two_started_at) {
        return NextResponse.json({ error: "Рунд 2 още не е започнал." }, { status: 409 });
      }

      const teamId = String(body.team_id || "");
      const { data: finalist, error } = await supabase
        .from("round_two_finalists")
        .select("*")
        .eq("team_id", teamId)
        .maybeSingle();
      if (error) throw error;
      if (!finalist) {
        return NextResponse.json({ error: "Отборът не е финалист." }, { status: 404 });
      }

      const [settingsUpdate, presentationUpdate] = await Promise.all([
        supabase
          .from("app_settings")
          .update({ voting_open: false, updated_at: now })
          .eq("id", 1),
        supabase
          .from("presentation_settings")
          .update({
            is_visible: true,
            status: "up_next",
            team_id: finalist.team_id,
            round_number: 2,
            song_title: finalist.selected_song_title,
            original_artist: finalist.selected_song_artist,
            reveal_place: null,
            reveal_score: null,
            updated_at: now,
          })
          .eq("id", 1),
      ]);
      if (settingsUpdate.error) throw settingsUpdate.error;
      if (presentationUpdate.error) throw presentationUpdate.error;
    }

    if (action === "resolve_tie") {
      if (!showState.round_two_started_at) {
        return NextResponse.json({ error: "Рунд 2 още не е започнал." }, { status: 409 });
      }

      const rankingState = await getFinalRanking();
      const tie = rankingState.unresolvedTieGroups[0];
      const teamId = String(body.team_id || "");
      if (!tie || !tie.teams.some((team) => team.team_id === teamId)) {
        return NextResponse.json(
          { error: "Избраният отбор не е в текущото равенство." },
          { status: 409 }
        );
      }

      const sameScoreTeams = rankingState.ranking.filter(
        (team) => team.score === tie.score
      );
      const alreadyResolved = sameScoreTeams.filter(
        (team) => team.tie_break_priority > 0
      ).length;
      const nextPriority = sameScoreTeams.length - alreadyResolved;

      const { error } = await supabase
        .from("round_two_finalists")
        .update({ tie_break_priority: nextPriority })
        .eq("team_id", teamId);
      if (error) throw error;
    }

    if (action === "start_final_reveal") {
      const rankingState = await getFinalRanking();
      if (!showState.round_two_started_at || !rankingState.allHaveScores) {
        return NextResponse.json(
          { error: "Финалното разкриване е достъпно след 5 приключили гласувания в Рунд 2." },
          { status: 409 }
        );
      }
      if (rankingState.unresolvedTieGroups.length > 0) {
        return NextResponse.json(
          { error: "Има равен резултат. Проведете тайбрек в залата и посочете победителя от равенството." },
          { status: 409 }
        );
      }

      const [stateUpdate, settingsUpdate, presentationUpdate] = await Promise.all([
        supabase
          .from("show_state")
          .update({
            final_reveal_started_at: showState.final_reveal_started_at || now,
            final_reveal_step: 0,
            updated_at: now,
          })
          .eq("id", 1),
        supabase
          .from("app_settings")
          .update({ voting_open: false, updated_at: now })
          .eq("id", 1),
        supabase
          .from("presentation_settings")
          .update({
            is_visible: true,
            status: "final_reveal",
            team_id: null,
            round_number: 2,
            song_title: null,
            original_artist: null,
            reveal_place: null,
            reveal_score: null,
            updated_at: now,
          })
          .eq("id", 1),
      ]);
      if (stateUpdate.error) throw stateUpdate.error;
      if (settingsUpdate.error) throw settingsUpdate.error;
      if (presentationUpdate.error) throw presentationUpdate.error;
    }

    if (action === "reveal_next") {
      const currentShowState = await getShowState();
      if (!currentShowState.final_reveal_started_at) {
        return NextResponse.json(
          { error: "Първо стартирай финалното разкриване." },
          { status: 409 }
        );
      }

      const rankingState = await getFinalRanking();
      if (rankingState.unresolvedTieGroups.length > 0) {
        return NextResponse.json({ error: "Има нерешено равенство." }, { status: 409 });
      }

      const currentStep = Number(currentShowState.final_reveal_step || 0);
      if (currentStep >= 5) {
        return NextResponse.json({ success: true, state: await buildRoundTwoState() });
      }

      const nextStep = currentStep + 1;
      const placeToReveal = 6 - nextStep;
      const revealed = rankingState.ranking.find(
        (item) => item.final_place === placeToReveal
      );
      if (!revealed) {
        return NextResponse.json({ error: "Не намерих резултат за разкриване." }, { status: 409 });
      }

      const [stateUpdate, presentationUpdate] = await Promise.all([
        supabase
          .from("show_state")
          .update({ final_reveal_step: nextStep, updated_at: now })
          .eq("id", 1),
        supabase
          .from("presentation_settings")
          .update({
            is_visible: true,
            status: "final_reveal",
            team_id: revealed.team_id,
            round_number: 2,
            reveal_place: revealed.final_place,
            reveal_score: revealed.score,
            updated_at: now,
          })
          .eq("id", 1),
      ]);
      if (stateUpdate.error) throw stateUpdate.error;
      if (presentationUpdate.error) throw presentationUpdate.error;
    }

    return NextResponse.json({ success: true, state: await buildRoundTwoState() });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неуспешно управление на Рунд 2.",
      },
      { status: 500 }
    );
  }
}
