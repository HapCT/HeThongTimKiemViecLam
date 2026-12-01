import { useEffect, useState } from 'react';
import { Modal, Button, Skeleton } from 'antd';
import { ExperimentOutlined } from '@ant-design/icons';
import api from '../api/client';
import MatchResult from './MatchResult';
import EmptyState from './ui/EmptyState';

// Doanh nghiệp xem AI đánh giá độ phù hợp của một hồ sơ; chưa có thì bấm chấm
export default function ApplicationMatchModal({ application, onClose, onScored }) {
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!application) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      setMatch(null);
      try {
        const res = await api.get(`/matches/application/${application.id}`);
        if (cancelled) return;
        setMatch(res.data);
        setAiConfigured(res.meta?.ai_configured !== false);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [application]);

  const handleScore = async () => {
    setScoring(true);
    setError('');
    try {
      const res = await api.post(`/matches/application/${application.id}`, {}, { timeout: 70000 });
      setMatch(res.data);
      onScored?.(application.id, res.data.score);
    } catch (err) {
      setError(err.message || 'Không đánh giá được hồ sơ. Thử lại sau ít phút.');
    } finally {
      setScoring(false);
    }
  };

  return (
    <Modal
      open={Boolean(application)}
      onCancel={onClose}
      footer={null}
      width={560}
      destroyOnHidden
      title={<span className="display">Độ phù hợp: {application?.candidate_name}</span>}
    >
      <p style={{ color: 'var(--ink-2)', marginBottom: 16 }}>{application?.job_title}</p>

      {loading ? (
        <Skeleton active paragraph={{ rows: 5 }} title={false} />
      ) : match ? (
        <>
          <MatchResult match={match} audience="company" />
          <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end' }}>
            <Button icon={<ExperimentOutlined />} loading={scoring} onClick={handleScore} disabled={!aiConfigured}>
              Chấm lại nếu CV hoặc tin đã đổi
            </Button>
          </div>
        </>
      ) : (
        <EmptyState
          title="Hồ sơ này chưa được chấm"
          description={aiConfigured
            ? 'Hồ sơ mới thường được chấm tự động sau khi nộp. Bấm để chấm ngay.'
            : 'Máy chủ chưa cấu hình khoá Gemini nên chưa chấm được.'}
          action={(
            <Button type="primary" icon={<ExperimentOutlined />} loading={scoring} onClick={handleScore} disabled={!aiConfigured}>
              {scoring ? 'Đang chấm' : 'Chấm độ phù hợp'}
            </Button>
          )}
        />
      )}

      {error && (
        <p role="alert" style={{ marginTop: 12, color: 'var(--brick)', background: 'var(--brick-tint)', padding: '8px 10px', borderRadius: 'var(--r-control)' }}>
          {error}
        </p>
      )}
    </Modal>
  );
}
