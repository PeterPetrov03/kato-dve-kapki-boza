export type VoterRole = "judge" | "participant" | "audience";
export type TeamType = "solo" | "duet" | "trio" | "group";

export type Team = {
  id: string;
  team_name: string;
  team_type: TeamType;
  performance_title: string;
  performance_original_artist: string | null;
  image_url: string | null;
  created_at: string;
};

export type Voter = {
  id: string;
  name: string;
  role: VoterRole;
  pin: string;
  created_at: string;
};
