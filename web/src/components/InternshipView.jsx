import { useRef, useState } from 'react';
import { Button, Input, InputNumber, Modal, Popconfirm, Progress, message } from 'antd';
import { DownloadOutlined, UploadOutlined } from '@ant-design/icons';
import api from '../api/client';
import { downloadInternshipReport } from '../api/fileHelper';
import StatusTag from './ui/StatusTag';
import { formatDay, formatScore, progressText, weekRange } from '../utils/internship';
import './InternshipView.css';

const { TextArea } = Input;

// Gọi API, báo kết quả rồi tải lại. Trả về true khi thành công để nơi gọi đóng ô nhập.
function useAction(onChanged) {
  const [busy, setBusy] = useState(null);
  const run = async (key, call) => {
    setBusy(key);
    try {
      const res = await call();
      message.success(res.message);
      await onChanged();
      return true;
    } catch (err) {
      message.error(err.message);
      return false;
    } finally {
      setBusy(null);
    }
  };
  return [busy, run];
}

// Việc sinh viên nên làm tiếp trong kỳ
function nextStep(item) {
  if (item.current_week === 0) return `Kỳ thực tập bắt đầu ngày ${formatDay(item.start_date)}. Nhật ký tuần 1 mở từ ngày đó.`;
  if (item.missing_logs > 0) return `Bạn còn thiếu nhật ký của ${item.missing_logs} tuần đã qua. Viết bù bên dưới.`;
  if (item.logs.length < item.current_week) return `Viết nhật ký tuần ${item.current_week} trước khi hết tuần.`;
  if (item.current_week === item.total_weeks && !item.has_report) return 'Đã đến tuần cuối. Nộp báo cáo thực tập để Khoa chấm.';
  if (item.has_report && !item.company_evaluated_at) return 'Đã nộp báo cáo. Đang chờ doanh nghiệp đánh giá.';
  if (item.has_report) return 'Đã đủ báo cáo và đánh giá. Đang chờ Khoa chấm.';
  return `Nhật ký đã đủ đến tuần ${item.current_week}.`;
}

function FeedbackLine({ who, text }) {
  return text ? <p className="intern__feedback"><strong>{who}:</strong> {text}</p> : null;
}

function WeekLog({ item, week, log, role, busy, run }) {
  const [draft, setDraft] = useState(null); // null: đang xem, chuỗi: đang viết
  const isStudent = role === 'candidate';
  const ownFeedback = role === 'company' ? log?.company_feedback : log?.faculty_feedback;
  const locked = Boolean(log?.company_feedback || log?.faculty_feedback);
  const canWrite = item.status === 'active' && (isStudent ? !locked : Boolean(log));
  const key = `log-${week}`;

  const save = async () => {
    const saved = await run(key, () => (isStudent
      ? api.put(`/internships/${item.id}/logs/${week}`, { content: draft })
      : api.patch(`/internships/${item.id}/logs/${week}/feedback`, { feedback: draft })));
    if (saved) setDraft(null);
  };

  const startLabel = isStudent ? (log ? 'Sửa nhật ký' : 'Viết nhật ký') : ownFeedback ? 'Sửa nhận xét' : 'Nhận xét';
  const inputLabel = isStudent ? `Nhật ký tuần ${week}` : `Nhận xét tuần ${week}`;

  return (
    <li className="intern__week">
      <div className="intern__week-head">
        <h3 className="intern__week-title">Tuần {week}</h3>
        <span className="intern__week-range">{weekRange(item, week)}</span>
        {!log && <span className="intern__week-missing">{week < item.current_week || item.status !== 'active' ? 'Chưa có nhật ký' : 'Tuần này, chưa viết'}</span>}
      </div>
      {log && !(isStudent && draft !== null) && <p className="intern__content">{log.content}</p>}
      <FeedbackLine who={item.company_name} text={log?.company_feedback} />
      <FeedbackLine who={item.lecturer_name ? 'Giảng viên' : 'Khoa'} text={log?.faculty_feedback} />
      {canWrite && draft === null && (
        <Button size="small" className="intern__week-btn" onClick={() => setDraft((isStudent ? log?.content : ownFeedback) || '')}>{startLabel}</Button>
      )}
      {draft !== null && (
        <div className="intern__form">
          <TextArea
            aria-label={inputLabel}
            autoSize={{ minRows: isStudent ? 4 : 2, maxRows: 14 }}
            maxLength={isStudent ? 5000 : 1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={isStudent ? 'Đã làm gì, học được gì, còn vướng chỗ nào?' : 'Điểm tốt và điều cần cải thiện trong tuần này'}
            autoFocus
          />
          <div className="intern__actions">
            <Button type="primary" loading={busy === key} disabled={!draft.trim()} onClick={save}>{isStudent ? 'Lưu nhật ký' : 'Gửi nhận xét'}</Button>
            <Button onClick={() => setDraft(null)}>Huỷ</Button>
          </div>
        </div>
      )}
    </li>
  );
}

function ReportPanel({ item, role, busy, run }) {
  const inputRef = useRef(null);
  const canSubmit = role === 'candidate' && item.status === 'active' && item.current_week > 0;

  const upload = (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // chọn lại đúng tệp vừa rồi vẫn nhận
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      message.error('Tệp lớn hơn 10 MB. Hãy nén ảnh trong báo cáo rồi nộp lại.');
      return;
    }
    const form = new FormData();
    form.append('file', file);
    run('report', () => api.post(`/internships/${item.id}/report`, form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 }));
  };

  return (
    <section className="panel">
      <h2 className="panel__title">Báo cáo thực tập</h2>
      {item.has_report ? (
        <div className="intern__report">
          <span className="intern__report-name">{item.report_name}</span>
          <span className="intern__note">Nộp lúc {new Date(item.report_submitted_at).toLocaleString('vi-VN')}</span>
        </div>
      ) : (
        <p className="intern__note">{role === 'candidate' ? 'Tệp PDF hoặc DOCX, tối đa 10 MB. Nộp lại được cho tới khi Khoa chấm.' : 'Sinh viên chưa nộp báo cáo.'}</p>
      )}
      <div className="intern__actions">
        {item.has_report && (
          <Button icon={<DownloadOutlined />} onClick={() => downloadInternshipReport(item).catch((err) => message.error(err.message))}>Tải báo cáo</Button>
        )}
        {canSubmit && (
          <>
            <input ref={inputRef} type="file" accept=".pdf,.docx" hidden onChange={upload} aria-label="Tệp báo cáo" />
            <Button type={item.has_report ? 'default' : 'primary'} icon={<UploadOutlined />} loading={busy === 'report'} onClick={() => inputRef.current.click()}>
              {item.has_report ? 'Nộp bản khác' : 'Nộp báo cáo'}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

// Ô chấm dùng chung: doanh nghiệp đánh giá, Khoa chấm và kết thúc
function ScoreForm({ label, initialScore, initialComment, commentRequired, submitText, confirmText, busy, onSubmit }) {
  const [score, setScore] = useState(initialScore);
  const [comment, setComment] = useState(initialComment || '');
  const ready = score !== null && (!commentRequired || comment.trim());
  const submit = () => onSubmit({ score, comment: comment.trim() });
  return (
    <div className="intern__form">
      <label className="intern__score-label">
        <span>{label}</span>
        <InputNumber min={0} max={10} step={0.5} value={score} onChange={setScore} aria-label={label} />
      </label>
      <TextArea aria-label="Nhận xét" autoSize={{ minRows: 3, maxRows: 10 }} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)}
        placeholder={commentRequired ? 'Thái độ, kỹ năng và kết quả công việc' : 'Nhận xét về báo cáo (không bắt buộc)'} />
      <div className="intern__actions">
        {confirmText ? (
          <Popconfirm title={confirmText} okText={submitText} cancelText="Để sau" onConfirm={submit} disabled={!ready}>
            <Button type="primary" loading={busy} disabled={!ready}>{submitText}</Button>
          </Popconfirm>
        ) : (
          <Button type="primary" loading={busy} disabled={!ready} onClick={submit}>{submitText}</Button>
        )}
      </div>
    </div>
  );
}

function Result({ who, score, comment }) {
  return (
    <div className="intern__result">
      <span className="intern__result-score display">{formatScore(score)}</span>
      <div>
        <strong>{who}</strong>
        <p className="intern__content">{comment || 'Không có nhận xét.'}</p>
      </div>
    </div>
  );
}

function ResultPanel({ item, role, busy, run }) {
  const [editing, setEditing] = useState(false);
  const evaluated = Boolean(item.company_evaluated_at);
  const open = item.status === 'active' && item.current_week > 0;
  const showEvaluation = evaluated && role !== 'candidate' ? true : item.status === 'completed';
  const canEvaluate = role === 'company' && open;
  const canGrade = (role === 'lecturer' || role === 'admin') && item.status === 'active';
  const missing = [!item.has_report && 'báo cáo của sinh viên', !evaluated && 'đánh giá của doanh nghiệp'].filter(Boolean);

  return (
    <section className="panel">
      <h2 className="panel__title">Đánh giá và điểm</h2>
      {role === 'candidate' && item.status === 'active' && (
        <p className="intern__note">{evaluated ? 'Doanh nghiệp đã đánh giá. ' : ''}Điểm hiện ở đây sau khi Khoa chấm và kết thúc kỳ thực tập.</p>
      )}
      {showEvaluation && !editing && <Result who={item.company_name} score={item.company_score} comment={item.company_comment} />}
      {item.status === 'completed' && <Result who={item.graded_by_lecturer || 'Khoa'} score={item.faculty_score} comment={item.faculty_comment} />}
      {item.status === 'stopped' && !showEvaluation && <p className="intern__note">Kỳ thực tập đã dừng nên không có điểm.</p>}
      {role === 'company' && item.status === 'active' && !open && <p className="intern__note">Đánh giá được từ ngày bắt đầu thực tập.</p>}

      {canEvaluate && evaluated && !editing && <div className="intern__actions"><Button onClick={() => setEditing(true)}>Sửa đánh giá</Button></div>}
      {canEvaluate && (!evaluated || editing) && (
        <ScoreForm
          label="Điểm của doanh nghiệp (0–10)" initialScore={item.company_score} initialComment={item.company_comment} commentRequired
          submitText="Lưu đánh giá" busy={busy === 'evaluate'}
          onSubmit={async (body) => { if (await run('evaluate', () => api.put(`/internships/${item.id}/company-evaluation`, body))) setEditing(false); }}
        />
      )}

      {canGrade && missing.length > 0 && <p className="intern__note">Chưa chấm được, còn thiếu {missing.join(' và ')}.</p>}
      {canGrade && open && missing.length === 0 && (
        <ScoreForm
          label="Điểm của Khoa (0–10)" initialScore={null} submitText="Chấm và kết thúc" busy={busy === 'grade'}
          confirmText={`Kỳ thực tập dự kiến tới ${formatDay(item.end_date)}. Chấm xong sẽ kết thúc ngay và không sửa lại được.`}
          onSubmit={(body) => run('grade', () => api.post(`/internships/${item.id}/grade`, body))}
        />
      )}
    </section>
  );
}

// Nội dung một kỳ thực tập đã xác nhận. role: candidate | company | lecturer | admin
export default function InternshipView({ item, role, onChanged }) {
  const [busy, run] = useAction(onChanged);
  const [stopReason, setStopReason] = useState(null); // null: hộp thoại đóng
  const logs = new Map(item.logs.map((l) => [l.week_no, l]));
  // Đang diễn ra: mọi tuần đã tới, mới nhất trước. Đã kết thúc: chỉ các tuần có nhật ký.
  const weeks = item.status === 'active'
    ? Array.from({ length: item.current_week }, (_, i) => item.current_week - i)
    : item.logs.map((l) => l.week_no).reverse();

  const stop = async () => {
    if (await run('stop', () => api.post(`/internships/${item.id}/stop`, { reason: stopReason }))) setStopReason(null);
  };

  return (
    <div className="intern">
      <section className="panel intern__summary">
        <div className="intern__summary-head">
          <div>
            <h2 className="intern__title display">{item.job_title}</h2>
            <p className="intern__sub">{role === 'candidate' ? item.company_name : `${item.candidate_name} · ${item.candidate_email}`}</p>
          </div>
          <StatusTag kind="internship" status={item.status} />
        </div>
        <dl className="intern__facts">
          <div><dt>Thời gian</dt><dd>{formatDay(item.start_date)} – {formatDay(item.end_date)}</dd></div>
          <div><dt>Nhật ký</dt><dd>{item.logs.length}/{item.total_weeks} tuần</dd></div>
          {(role === 'admin' || role === 'lecturer') && <div><dt>Doanh nghiệp</dt><dd>{item.company_name}</dd></div>}
          {role !== 'lecturer' && <div><dt>Giảng viên hướng dẫn</dt><dd>{item.lecturer_name || 'Khoa chưa phân'}{item.lecturer_name && <span className="intern__contact">{item.lecturer_email}</span>}</dd></div>}
          {role !== 'candidate' && item.candidate_phone && <div><dt>Điện thoại</dt><dd>{item.candidate_phone}</dd></div>}
          {role !== 'candidate' && item.major && <div><dt>Ngành học</dt><dd>{item.major}</dd></div>}
        </dl>
        {item.status === 'active' && (
          <>
            <div className="intern__progress">
              <span>{progressText(item)}</span>
              <Progress percent={Math.round((item.current_week / item.total_weeks) * 100)} showInfo={false} strokeColor="var(--pine)" aria-label="Tiến độ kỳ thực tập" />
            </div>
            {role === 'candidate' && <p className="intern__next">{nextStep(item)}</p>}
            {role !== 'candidate' && item.missing_logs > 0 && <p className="intern__warn">Thiếu nhật ký của {item.missing_logs} tuần đã qua.</p>}
          </>
        )}
        {item.status === 'stopped' && <p className="intern__warn">Khoa đã dừng kỳ thực tập. Lý do: {item.stop_reason}</p>}
        {role === 'admin' && item.status === 'active' && (
          <div className="intern__actions"><Button danger onClick={() => setStopReason('')}>Dừng kỳ thực tập</Button></div>
        )}
      </section>

      <div className="intern__grid">
        <section className="panel">
          <h2 className="panel__title">Nhật ký tuần</h2>
          {role === 'candidate' && item.status === 'active' && (
            <p className="intern__note">{item.company_name}, giảng viên hướng dẫn và Khoa đọc được nhật ký, báo cáo của bạn. Tuần đã có nhận xét thì không sửa được nữa.</p>
          )}
          {weeks.length === 0 ? (
            <p className="intern__note">{item.status === 'active' ? 'Kỳ thực tập chưa bắt đầu.' : 'Không có nhật ký nào.'}</p>
          ) : (
            <ul className="intern__weeks">
              {weeks.map((week) => <WeekLog key={week} item={item} week={week} log={logs.get(week)} role={role} busy={busy} run={run} />)}
            </ul>
          )}
        </section>
        <div>
          <ReportPanel item={item} role={role} busy={busy} run={run} />
          <ResultPanel item={item} role={role} busy={busy} run={run} />
        </div>
      </div>

      <Modal
        open={stopReason !== null}
        title="Dừng kỳ thực tập"
        okText="Dừng kỳ thực tập"
        cancelText="Để sau"
        okButtonProps={{ danger: true, disabled: !stopReason?.trim(), loading: busy === 'stop' }}
        onOk={stop}
        onCancel={() => setStopReason(null)}
      >
        <p className="intern__note">Sinh viên và doanh nghiệp sẽ nhận được lý do. Kỳ đã dừng không mở lại được.</p>
        <TextArea aria-label="Lý do dừng" rows={3} maxLength={500} value={stopReason || ''} onChange={(e) => setStopReason(e.target.value)} placeholder="Ví dụ: sinh viên chuyển sang công ty khác" />
      </Modal>
    </div>
  );
}
