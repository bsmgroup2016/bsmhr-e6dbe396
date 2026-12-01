import { createFileRoute } from "@tanstack/react-router";
import { isMonthlyClaimFolder, uploadFolder } from "@/core/monthly-claim-storage";
import {
  ALLOWED_EXT,
  r2Client,
  registerObject,
  ObjectMetadataError,
  uploadAllowance,
  uploadsToday,
  verifyUser,
} from "@/lib/r2.server";

export const Route = createFileRoute("/api/public/r2-upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const userId = await verifyUser(request);
        if (!userId) return new Response("Unauthorized", { status: 401 });

        let form: FormData;
        try {
          form = await request.formData();
        } catch {
          return new Response("Invalid form data", { status: 400 });
        }
        const file = form.get("file");
        let folder: string;
        try { folder = uploadFolder(String(form.get("folder") || "documents")); }
        catch { return new Response("Invalid upload folder", { status: 400 }); }
        const employeeId = String(form.get("employeeId") || "").trim() || null;
        const monthly = isMonthlyClaimFolder(folder);
        if (folder === "claim-templates" || monthly) {
          const { authenticate } = await import("@/lib/api-v1.server");
          const { canAccess } = await import("@/core/access");
          const caller = await authenticate(request);
          if (!caller || !canAccess("/claim-generator", caller.roles)) return new Response("Claim sheet access required", { status: 403 });
          if (folder === "claim-templates" && (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx"))) return new Response("An .xlsx template is required", { status: 400 });
          if (folder.startsWith("claims/") && (!(file instanceof File) || !file.name.toLowerCase().endsWith(".xlsx"))) return new Response("An .xlsx workbook is required", { status: 400 });
        }
        if (!(file instanceof File) || file.size === 0) {
          return new Response("No file provided", { status: 400 });
        }
        const allowance = await uploadAllowance(userId);
        if (file.size > allowance.maxBytes) {
          return new Response("File too large", { status: 413 });
        }
        if ((await uploadsToday(userId)) >= allowance.dailyLimit) {
          return new Response("Daily upload limit reached", { status: 429 });
        }

        const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
        if (!ALLOWED_EXT.includes(ext)) {
          return new Response("File type not allowed", { status: 415 });
        }
        let key = "";

        try {
          const bytes = await file.arrayBuffer();
          const digest = async (data: ArrayBuffer) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), byte => byte.toString(16).padStart(2, "0")).join("");
          const hash = monthly ? await digest(bytes) : "";
          // Identical retries/recovery in the same month reuse an owner-scoped file key.
          key = monthly ? `${folder}/${userId}-${hash}.${ext}` : `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
          const { client, base } = r2Client(key);
          const put = await client.fetch(`${base}/${key}`, {
            method: "PUT",
            body: bytes,
            headers: { "Content-Type": file.type || "application/octet-stream" },
          });
          if (!put.ok) {
            return new Response(`R2 upload failed (${put.status})`, { status: 502 });
          }
          if (monthly) {
            const readBack = await client.fetch(`${base}/${key}`);
            if (!readBack.ok) return new Response("Could not verify the saved monthly file", { status: 502 });
            const saved = await readBack.arrayBuffer();
            if (saved.byteLength !== bytes.byteLength || await digest(saved) !== hash) return new Response("Monthly file verification failed", { status: 502 });
          }
          await registerObject({
            key,
            folder: folder || "documents",
            original_name: file.name,
            content_type: file.type || "application/octet-stream",
            size: file.size,
            employee_id: employeeId,
            uploaded_by: userId,
          });
        } catch (error) {
          if (error instanceof ObjectMetadataError) return new Response(error.message, { status: 502 });
          return new Response("R2 upload failed", { status: 500 });
        }

        return Response.json({
          key,
          url: `/api/public/r2-file?key=${encodeURIComponent(key)}`,
          size: file.size,
          contentType: file.type || "application/octet-stream",
          name: file.name,
        });
      },
    },
  },
});