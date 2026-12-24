// جسر الجهاز: الحفظ في ملف على Android، والتنزيل في المتصفح، واستيراد المشروع.
interface AndroidHost {
  platform?: () => string;
  saveStart?: (name: string, mime: string) => string;
  saveChunk?: (id: string, base64: string) => boolean;
  saveEnd?: (id: string) => string;
  saveAbort?: (id: string) => void;
  pickFile?: () => void;
  shareFile?: (path: string, mime: string) => void;
  vibrate?: (ms: number) => void;
}

declare global {
  interface Window {
    AppHost?: AndroidHost;
    __kidsPicked?: (name: string, base64: string) => void;
    __kidsPickFailed?: (reason: string) => void;
    appBack?: () => boolean;
  }
}

const host: AndroidHost | undefined = typeof window !== "undefined" ? window.AppHost : undefined;

export const isAndroid = !!host?.saveStart;

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    binary += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function saveBlob(blob: Blob, filename: string): Promise<{ method: "android" | "download"; path?: string }> {
  if (host?.saveStart && host.saveChunk && host.saveEnd) {
    const id = host.saveStart(filename, blob.type || "application/octet-stream");
    const chunkSize = 480 * 1024;
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const part = blob.slice(offset, offset + chunkSize);
      const ok = host.saveChunk(id, await blobToBase64(part));
      if (!ok) {
        host.saveAbort?.(id);
        throw new Error("تعذّر الحفظ على الجهاز (الذاكرة ممتلئة؟)");
      }
    }
    const path = host.saveEnd(id);
    if (!path || path.startsWith("ERR:")) throw new Error(path || "لم يُحفظ الملف");
    return { method: "android", path };
  }
  download(blob, filename);
  return { method: "download" };
}

 export function pickFile(): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    if (host?.pickFile) {
      window.__kidsPicked = (name, base64) => {
        delete window.__kidsPicked;
        delete window.__kidsPickFailed;
        try {
          const binary = atob(base64);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          resolve({ name, text: new TextDecoder().decode(bytes) });
        } catch {
          resolve(null);
        }
      };
      window.__kidsPickFailed = () => {
        delete window.__kidsPicked;
        delete window.__kidsPickFailed;
        resolve(null);
      };
      try {
        host.pickFile();
      } catch {
        resolve(null);
      }
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ name: file.name, text: await file.text() });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export function shareFile(path: string, mime: string) {
  if (host?.shareFile) host.shareFile(path, mime);
}

export function vibrate(ms = 12) {
  host?.vibrate?.(ms);
  if (!host && navigator.vibrate) navigator.vibrate(ms);
}

export function setBackHandler(fn: (() => boolean) | null) {
  window.appBack = fn ? () => !!fn() : undefined;
}
