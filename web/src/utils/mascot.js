// Cho các trang nhờ cú linh vật nói một câu, không cần truyền props qua nhiều tầng.
// key: mỗi key chỉ nói một lần mỗi phiên.
export const MASCOT_SAY_EVENT = 'mascot:say';

export function mascotSay({ key, text }) {
  window.dispatchEvent(new CustomEvent(MASCOT_SAY_EVENT, { detail: { key, text } }));
}
