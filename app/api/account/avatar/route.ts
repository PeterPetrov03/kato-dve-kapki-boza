import { NextResponse } from "next/server";
import { getAdminSupabase } from "../../../../lib/adminServer";

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function getExtension(file: File) {
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const teamId = String(formData.get("team_id") || "").trim();
    const pin = String(formData.get("pin") || "").trim();
    const file = formData.get("file");

    if (!teamId || !pin || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Липсват отбор, PIN или снимка." },
        { status: 400 },
      );
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Позволени са JPG, PNG и WEBP снимки." },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Снимката трябва да е до 5 MB." },
        { status: 400 },
      );
    }

    const supabase = getAdminSupabase();
    const { data: team, error: teamError } = await supabase
      .from("teams")
      .select("id,pin,image_url")
      .eq("id", teamId)
      .eq("pin", pin)
      .maybeSingle();

    if (teamError || !team) {
      return NextResponse.json(
        { error: "Невалиден отбор или PIN код." },
        { status: 401 },
      );
    }

    const extension = getExtension(file);
    const objectPath = `${teamId}/profile-${Date.now()}.${extension}`;
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("team-images")
      .upload(objectPath, buffer, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { data: publicUrlData } = supabase.storage
      .from("team-images")
      .getPublicUrl(objectPath);

    const imageUrl = publicUrlData.publicUrl;
    const { error: updateError } = await supabase
      .from("teams")
      .update({ image_url: imageUrl })
      .eq("id", teamId);

    if (updateError) {
      await supabase.storage.from("team-images").remove([objectPath]);
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ image_url: imageUrl });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Неочаквана грешка при качването.",
      },
      { status: 500 },
    );
  }
}
