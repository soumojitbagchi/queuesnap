const maxFileBytes = 2 * 1024 * 1024;
const maxBodyBytes = 5 * 1024 * 1024;
const allowedText = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/u;

async function boundedForm(request: Request): Promise<FormData | null> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type) || !request.body) return null;
  const size = Number(request.headers.get("content-length"));
  if (Number.isFinite(size) && size > maxBodyBytes) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > maxBodyBytes) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  try {
    return await new Request("http://localhost", { method: "POST", headers: { "content-type": type }, body: new Blob(chunks as BlobPart[]) }).formData();
  } catch { return null; }
}
function field(form: FormData, name: string, max: number, required = true): string | null {
  const values = form.getAll(name);
  if (values.length !== 1 || typeof values[0] !== "string") return null;
  const value = values[0].trim();
  if ((required && !value) || [...value].length > max || !allowedText.test(value)) return null;
  return value;
}
async function file(form: FormData, name: string, required: boolean, document = false) {
  const values = form.getAll(name);
  if (values.length === 0) return required ? null : { data: null, type: null };
  if (values.length !== 1 || !(values[0] instanceof File)) return null;
  const f = values[0];
  if (!f.size) return required ? null : { data: null, type: null };
  if (f.size > maxFileBytes) return null;
  const bytes = new Uint8Array(await f.arrayBuffer());
  const png = bytes.length > 8 && [137,80,78,71,13,10,26,10].every((b, i) => bytes[i] === b);
  const jpeg = bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  const pdf = document && bytes.length > 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  const type = png ? "image/png" : jpeg ? "image/jpeg" : webp ? "image/webp" : pdf ? "application/pdf" : null;
  return type ? { data: Buffer.from(bytes).toString("base64"), type } : null;
}
export async function readVerificationSubmission(request: Request, kind: "business" | "outlet") {
  const form = await boundedForm(request);
  if (!form) return null;
  const name = field(form, "contactName", 150), phone = field(form, "contactPhone", 32);
  const businessType = field(form, "businessType", 100), description = field(form, "description", 1000);
  const role = field(form, "role", 500), link = field(form, "link", 1000, false);
  if (name === null || phone === null || businessType === null || description === null || role === null || link === null) return null;
  if (link) { try { const u = new URL(link); if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null; } catch { return null; } }
  const photo = await file(form, "photo", kind === "outlet");
  const document = await file(form, "document", false, true);
  if (!photo || !document) return null;
  return { details: { contactName: name, contactPhone: phone, businessType, description, role, link }, photo, document };
}
