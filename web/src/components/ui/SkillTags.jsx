import { useNavigate } from 'react-router-dom';
import './SkillTags.css';

// Nhãn kỹ năng của tin. Bấm một nhãn thì tìm các tin có kỹ năng đó.
// max: số nhãn hiện ra, phần còn lại ghi "+n". onSelect: thay cho việc mở trang Việc làm.
export default function SkillTags({ skills, max = 8, onSelect }) {
  const navigate = useNavigate();
  if (!skills?.length) return null;
  const hidden = skills.slice(max);

  const select = (event, skill) => {
    event.stopPropagation(); // nằm trong thẻ tin, bấm nhãn không mở tin
    if (onSelect) onSelect(skill);
    else navigate(`/jobs?keyword=${encodeURIComponent(skill)}`);
  };

  return (
    <div className="skill-tags">
      {skills.slice(0, max).map((skill) => (
        <button
          key={skill}
          type="button"
          className="skill-tags__item"
          onClick={(e) => select(e, skill)}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label={`Tìm tin cần ${skill}`}
        >
          {skill}
        </button>
      ))}
      {hidden.length > 0 && <span className="skill-tags__more" title={hidden.join(', ')}>+{hidden.length}</span>}
    </div>
  );
}
