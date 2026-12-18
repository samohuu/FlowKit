import type { Task } from "./model";
import { shift } from "./personal";

const escapeText = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
const compact = (s: string) => s.replaceAll("-", "");
function fold(text: string) {
  const encoder = new TextEncoder();
  let bytes = 0,
    result = "";
  for (const char of text) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    bytes += size;
    result += char;
  }
  return result;
}
export function calendarText(tasks: Task[], workspace: string) {
  const created = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//FlowKit//Personal Planner//ZH",
    "CALSCALE:GREGORIAN",
  ];
  for (const t of tasks) {
    if (!t.due) continue;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + workspace + "-" + t.id + "@flowkit.local",
      "DTSTAMP:" + created,
      "SEQUENCE:" + t.version,
      "DTSTART;VALUE=DATE:" + compact(t.due),
    );
    if (t.due !== "9999-12-31")
      lines.push("DTEND;VALUE=DATE:" + compact(shift(t.due, 1)));
    lines.push(
      "TRANSP:TRANSPARENT",
      "SUMMARY:" + escapeText((t.status === 3 ? "✓ " : "") + t.title),
      "DESCRIPTION:" +
        escapeText(
          (t.estimate ? "预计 " + t.estimate + " 分钟\n" : "") + t.body,
        ),
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[<>:"/\\|?*]/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
