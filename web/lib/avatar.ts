// Подготовка аватарки на клиенте: центральный квадрат, 512×512, JPEG q≈0.85.
export const AVATAR_SIZE = 512;
const MAX_INPUT_BYTES = 12 * 1024 * 1024;

export async function fileToAvatarDataUrl(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Подойдёт JPEG, PNG или WebP");
  if (file.size > MAX_INPUT_BYTES) throw new Error("Файл слишком большой (до 12 МБ)");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => fail(new Error("Не удалось прочитать изображение"));
      im.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("Не удалось прочитать изображение");
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Браузер не поддерживает обработку изображений");
    ctx.fillStyle = "#fff"; // прозрачный PNG -> белый фон (JPEG без альфы)
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}
