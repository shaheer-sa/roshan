import { z } from "zod";
import { ensureConfigured, jsonError, jsonOk, parseJsonBody, requireAuthUser, verifySameOrigin } from "@/lib/api-helpers";
import { createAdminClient } from "@/lib/supabase/admin";
import { applianceCreateSchema, appliancePlanPatchSchema, resolveCanonicalAppliance } from "@/lib/validation";

const uuidSchema = z.string().uuid("Invalid appliance ID.");

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = applianceCreateSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid appliance details.", 400);
  }

  const canonical = resolveCanonicalAppliance(parsed.data);
  const hours = Math.round(parsed.data.hours * 10) / 10;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("appliances")
    .insert({
      user_id: user.id,
      type: parsed.data.type,
      label: canonical.label,
      detail: canonical.detail,
      count: parsed.data.count,
      kw: canonical.kw,
      hours,
    })
    .select("id, type, label, detail, count, kw, hours")
    .single();

  if (error || !data) {
    return jsonError("Could not save appliance.", 500);
  }

  return jsonOk(
    {
      appliance: {
        id: data.id,
        type: data.type,
        label: data.label,
        detail: data.detail,
        count: data.count,
        kw: Number(data.kw),
        hours: Number(data.hours),
      },
    },
    201
  );
}

export async function PATCH(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const bodyRes = await parseJsonBody(req);
  if (bodyRes.errorResponse) return bodyRes.errorResponse;

  const parsed = appliancePlanPatchSchema.safeParse(bodyRes.data);
  if (!parsed.success) {
    return jsonError(parsed.error.issues[0]?.message ?? "Invalid planner hours.", 400);
  }

  // Single atomic PostgreSQL transaction via restricted RPC
  const admin = createAdminClient();
  const { error } = await admin.rpc("update_appliance_plan", {
    p_user_id: user.id,
    p_updates: parsed.data.updates,
  });

  if (error) {
    if (error.code === "42501") {
      return jsonError("One or more appliances were not found for your account.", 403);
    }
    if (error.code === "22023") {
      return jsonError("Invalid planner hours.", 400);
    }
    return jsonError("Could not update appliance planner hours.", 500);
  }

  return jsonOk({ ok: true });
}

export async function DELETE(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthUser();
  if (auth.errorResponse) return auth.errorResponse;
  const { user, supabase } = auth;

  const cfgErr = ensureConfigured(true);
  if (cfgErr) return cfgErr;

  const id = new URL(req.url).searchParams.get("id") ?? "";
  const idParsed = uuidSchema.safeParse(id);
  if (!idParsed.success) {
    return jsonError("Invalid appliance ID.", 400);
  }

  const { data: existing } = await supabase
    .from("appliances")
    .select("id")
    .eq("id", idParsed.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existing) {
    return jsonError("Appliance not found.", 404);
  }

  const admin = createAdminClient();
  const { error } = await admin
    .from("appliances")
    .delete()
    .eq("id", idParsed.data)
    .eq("user_id", user.id);

  if (error) {
    return jsonError("Could not remove appliance.", 500);
  }

  return jsonOk({ ok: true });
}
