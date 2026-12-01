import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Select, Skeleton } from 'antd';
import { ExperimentOutlined } from '@ant-design/icons';
import api from '../api/client';
import MatchResult from './MatchResult';
import './MatchResult.css';

// Khối ở trang chi tiết tin: sinh viên chọn CV, AI chấm độ phù hợp với tin này
export default function CvMatchPanel({ jobId }) {
  const [cvs, setCvs] = useState(null);
  const [cvId, setCvId] = useState();
  const [checking, setChecking] = useState(false);
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/candidates/cvs');
        if (cancelled) return;
        const list = res?.data || [];
        setCvs(list);
        setCvId((list.find((c) => c.is_default) || list[0])?.id);
      } catch (err) {
        if (cancelled) return;
        setCvs([]);
        setError(err.message);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    setError('');
    setMatch(null);
    try {
      const res = await api.post('/matches/check', { job_id: jobId, cv_id: cvId }, { timeout: 70000 });
      setMatch(res.data);
    } catch (err) {
      setError(err.message || 'Không đánh giá được CV. Thử lại sau ít phút.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <section className="panel cv-match" aria-labelledby="cv-match-title">
      <h2 id="cv-match-title" className="panel__title">CV của bạn hợp với tin này đến đâu?</h2>

      {cvs === null ? (
        <Skeleton active paragraph={{ rows: 2 }} title={false} />
      ) : cvs.length === 0 ? (
        <p className="cv-match__hint">
          Bạn chưa có CV nào. <Link to="/candidate/cvs">Tạo CV</Link> rồi quay lại để AI đánh giá.
        </p>
      ) : (
        <>
          <p className="cv-match__hint">AI đọc CV và yêu cầu của tin, chỉ ra điểm đáp ứng và phần còn thiếu.</p>
          <div className="cv-match__form">
            <Select
              value={cvId}
              onChange={(v) => { setCvId(v); setMatch(null); }}
              options={cvs.map((c) => ({ value: c.id, label: c.title }))}
              aria-label="Chọn CV để đánh giá"
              className="cv-match__select"
            />
            <Button icon={<ExperimentOutlined />} onClick={handleCheck} loading={checking} disabled={!cvId}>
              {checking ? 'Đang đánh giá' : 'Kiểm tra độ phù hợp'}
            </Button>
          </div>
        </>
      )}

      {checking && <p className="cv-match__hint">Thường mất 5–20 giây.</p>}
      {error && <p className="cv-match__error" role="alert">{error}</p>}
      {match && <div className="cv-match__result"><MatchResult match={match} /></div>}
    </section>
  );
}
