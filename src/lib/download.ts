import { localTime } from "./ready-time";

export function downloadJSON(text: string, name: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = `${name}-${localTime(new Date()).date}.json`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
