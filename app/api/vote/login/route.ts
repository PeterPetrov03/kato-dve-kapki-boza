import { NextResponse } from "next/server";
import { findPinOwner, getVoteGroupForRole } from "../../../../lib/votingServer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { pin?: string };
    const pin = String(body.pin || "").trim();

    if (pin.length < 4) {
      return NextResponse.json(
        { error: "Въведи валиден PIN код." },
        { status: 400 }
      );
    }

    const owner = await findPinOwner(pin);

    if (owner.ambiguous) {
      return NextResponse.json(
        {
          error:
            "Този PIN се използва едновременно от отбор и от човек. Администраторът трябва да промени единия PIN.",
        },
        { status: 409 }
      );
    }

    if (owner.voter) {
      const role = String(owner.voter.role);

      if (role === "participant") {
        return NextResponse.json(
          {
            error:
              "Участниците влизат с PIN-а на отбора и после избират собственото си име.",
          },
          { status: 400 }
        );
      }

      return NextResponse.json({
        kind: "voter",
        identity: {
          id: owner.voter.id,
          name: owner.voter.name,
          role,
          group: getVoteGroupForRole(role),
          team_id: owner.voter.team_id || null,
        },
      });
    }

    if (owner.team) {
      const { data: members, error } = await owner.supabase
        .from("team_members")
        .select("id, name")
        .eq("team_id", owner.team.id)
        .order("created_at", { ascending: true });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        kind: "team",
        team: {
          id: owner.team.id,
          team_name: owner.team.team_name,
        },
        members: members || [],
      });
    }

    return NextResponse.json(
      { error: "Няма намерен профил с този PIN." },
      { status: 404 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Възникна грешка при входа.",
      },
      { status: 500 }
    );
  }
}
