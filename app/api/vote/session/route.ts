import { NextResponse } from "next/server";
import { getCurrentVotingContext } from "../../../../lib/votingServer";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const context = await getCurrentVotingContext();
    const isOpen = Boolean(
      context.settings.voting_open && context.session?.status === "open"
    );

    return NextResponse.json(
      {
        voting_open: isOpen,
        phase: context.presentation.status,
        round_number: context.presentation.round_number,
        team: context.team,
        session: context.session
          ? {
              id: context.session.id,
              team_id: context.session.team_id,
              round_number: context.session.round_number,
              status: context.session.status,
              opened_at: context.session.opened_at,
              closed_at: context.session.closed_at,
            }
          : null,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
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
