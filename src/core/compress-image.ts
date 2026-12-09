// ย่อรูปฝั่งเบราว์เซอร์ก่อนอัปโหลด — รูปมือถือ 4-5MB เหลือ ~200-400KB
// อ่านตัวหนังสือบนบิลได้ชัดเท่าเดิม แต่ประหยัดที่เก็บใน DB หลายเท่า
const MAX_DIMENSION = 1600;
const QUALITY = 0.75;

export async function compressImage(file: File): Promise<File> {
  // PDF หรือไฟล์ที่ไม่ใช่รูป — ส่งผ่านตรงๆ
  if (!file.type.startsWith("image/")) return file;

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(bitmap.width, bitmap.height)
  );
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", QUALITY)
  );
  if (!blob) return file;

  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}
