import { matchLevel } from '../utils/matchLevel';
import './MatchResult.css';

// Kết quả AI chấm độ phù hợp CV - tin. audience: 'candidate' | 'company' (đổi tiêu đề mục gợi ý)
export default function MatchResult({ match, audience = 'candidate' }) {
  const level = matchLevel(match.score);
  return (
    <div className={`match-result is-${level.tone}`}>
      <div className="match-result__head">
        <span className="match-result__score display">{match.score}</span>
        <div className="match-result__level">
          <strong>{level.text}</strong>
          <span>trên thang 100</span>
        </div>
      </div>
      <div className="match-result__bar" role="img" aria-label={`Độ phù hợp ${match.score} trên 100`}>
        <span style={{ width: `${match.score}%` }} />
      </div>

      <p className="match-result__summary">{match.summary}</p>

      {match.matched_skills?.length > 0 && (
        <div className="match-result__group">
          <p className="match-result__label">Đáp ứng</p>
          <ul className="match-result__chips is-good">
            {match.matched_skills.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      )}
      {match.missing_skills?.length > 0 && (
        <div className="match-result__group">
          <p className="match-result__label">Chưa thể hiện trong CV</p>
          <ul className="match-result__chips is-missing">
            {match.missing_skills.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      )}
      {match.suggestions?.length > 0 && (
        <div className="match-result__group">
          <p className="match-result__label">{audience === 'company' ? 'Gợi ý AI đưa cho ứng viên' : 'Gợi ý sửa CV'}</p>
          <ul className="match-result__tips">
            {match.suggestions.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </div>
      )}

      <p className="match-result__note">Đánh giá do AI thực hiện dựa trên CV và mô tả tin, chỉ để tham khảo.</p>
    </div>
  );
}
