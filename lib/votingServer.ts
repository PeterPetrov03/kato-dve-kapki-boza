import { getAdminSupabase } from "./adminServer";

export type VoteGroup = "jury" | "participant" | "audience";
export type VoteIdentityKind = "voter" | "participant";

export type VoteIdentityInput = {
  pin: string;
  kind: VoteIdentityKind;
  id: string;
};

export function getVoteGroupForRole(role: string): VoteGroup {
  if (role === "judge") return "jury";
  if (role === "participant") return "participant";
  return "audience";
}

export async function findPinOwner(pinValue: string) {
  const pin = pinValue.trim();
  const supabase = getAdminSupabase();

  const [voterResult, teamResult] = await Promise.all([
    supabase
      .from("voters")
      .select("id, name, role, pin, team_id")
      .eq("pin", pin)
      .maybeSingle(),
    supabase
      .from("teams")
      .select("id, team_name, pin")
      .eq("pin", pin)
      .maybeSingle(),
  ]);

  if (voterResult.error) throw voterResult.error;
  if (teamResult.error) throw teamResult.error;

  if (voterResult.data && teamResult.data) {
    return {
      ambiguous: true as const,
      voter: voterResult.data,
      team: teamResult.data,
      supabase,
    };
  }

  return {
    ambiguous: false as const,
    voter: voterResult.data,
    team: teamResult.data,
    supabase,
  };
}

export async function resolveVoteIdentity(input: VoteIdentityInput) {
  const pin = input.pin.trim();
  const owner = await findPinOwner(pin);

  if (owner.ambiguous) {
    throw new Error(
      "Този PIN се използва едновременно от отбор и от човек. Администраторът трябва да промени единия PIN."
    );
  }

  if (input.kind === "voter") {
    if (!owner.voter || owner.voter.id !== input.id) {
      throw new Error("Невалиден PIN или профил.");
    }

    if (owner.voter.role === "participant") {
      throw new Error(
        "Участниците влизат с PIN-а на отбора и после избират собственото си име."
      );
    }

    return {
      kind: "voter" as const,
      id: owner.voter.id as string,
      name: owner.voter.name as string,
      role: owner.voter.role as string,
      group: getVoteGroupForRole(owner.voter.role as string),
      teamId: (owner.voter.team_id as string | null) || null,
      supabase: owner.supabase,
    };
  }

  if (!owner.team) {
    throw new Error("Невалиден PIN на отбор.");
  }

  const { data: member, error } = await owner.supabase
    .from("team_members")
    .select("id, name, team_id")
    .eq("id", input.id)
    .eq("team_id", owner.team.id)
    .maybeSingle();

  if (error) throw error;
  if (!member) {
    throw new Error("Този участник не принадлежи към отбора с въведения PIN.");
  }

  return {
    kind: "participant" as const,
    id: member.id as string,
    name: member.name as string,
    role: "participant",
    group: "participant" as const,
    teamId: member.team_id as string,
    teamName: owner.team.team_name as string,
    supabase: owner.supabase,
  };
}

export async function getCurrentVotingContext() {
  const supabase = getAdminSupabase();

  const [settingsResult, presentationResult] = await Promise.all([
    supabase
      .from("app_settings")
      .select("voting_open")
      .eq("id", 1)
      .single(),
    supabase
      .from("presentation_settings")
      .select("*")
      .eq("id", 1)
      .single(),
  ]);

  if (settingsResult.error) throw settingsResult.error;
  if (presentationResult.error) throw presentationResult.error;

  const presentation = presentationResult.data;
  let team = null;
  let session = null;

  if (presentation.team_id) {
    const [teamResult, sessionResult] = await Promise.all([
      supabase
        .from("teams")
        .select(
          "id, team_name, performance_title, performance_original_artist, image_url"
        )
        .eq("id", presentation.team_id)
        .maybeSingle(),
      supabase
        .from("voting_sessions")
        .select("*")
        .eq("team_id", presentation.team_id)
        .eq("round_number", presentation.round_number)
        .maybeSingle(),
    ]);

    if (teamResult.error) throw teamResult.error;
    if (sessionResult.error) throw sessionResult.error;

    team = teamResult.data;
    session = sessionResult.data;
  }

  return {
    supabase,
    settings: settingsResult.data,
    presentation,
    team,
    session,
  };
}
