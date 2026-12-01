// Mức đánh giá theo thang điểm trong lời dặn Gemini (backend/services/cvMatchService.js)
export function matchLevel(score) {
  if (score >= 85) return { text: 'Rất phù hợp', tone: 'high' };
  if (score >= 65) return { text: 'Khá phù hợp', tone: 'mid' };
  if (score >= 40) return { text: 'Phù hợp một phần', tone: 'low' };
  return { text: 'Chưa phù hợp', tone: 'none' };
}
