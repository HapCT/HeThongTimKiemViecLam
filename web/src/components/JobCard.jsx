import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Tooltip, message } from 'antd';
import { EnvironmentOutlined, WalletOutlined, HeartOutlined, HeartFilled } from '@ant-design/icons';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { isDeadlinePassed } from '../utils/jobDeadline';
import { formatSalary, formatInternship, JOB_TYPE_LABELS, APPLICATION_STATUS_LABELS } from '../utils/jobFormat';
import DeadlineStamp from './ui/DeadlineStamp';
import SkillTags from './ui/SkillTags';
import './JobCard.css';

export default function JobCard({ job, onSelect, onSkill, reason }) {
  const navigate = useNavigate();
  const { isCandidate } = useAuth();
  const [saved, setSaved] = useState(Boolean(job.is_saved));
  const [saving, setSaving] = useState(false);

  const internship = formatInternship(job);
  const closed = job.status === 'closed' || isDeadlinePassed(job.deadline);

  const handleToggleSave = async (e) => {
    e.stopPropagation();
    if (!isCandidate) {
      message.info('Đăng nhập bằng tài khoản sinh viên để lưu tin');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/saved-jobs/toggle', { job_id: job.id });
      if (res?.data) {
        setSaved(res.data.is_saved);
        message.success(res.message);
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const openJob = () => {
    if (onSelect) onSelect(job);
    else if (job.id) navigate(`/jobs/${job.id}`);
  };

  const openCompany = (e) => {
    if (!job.company_id) return;
    e.stopPropagation();
    navigate(`/companies/${job.company_id}`);
  };

  return (
    <article
      className={`job-card hover-lift${closed ? ' is-closed' : ''}`}
      onClick={openJob}
      onKeyDown={(e) => { if (e.key === 'Enter') openJob(); }}
      tabIndex={0}
      aria-label={`${job.title}, ${job.company_name}`}
    >
      <DeadlineStamp deadline={job.deadline} />

      <div className="job-card__body">
        <div className="job-card__head">
          <div className="job-card__titles">
            <h3 className="job-card__title display">{job.title}</h3>
            <button type="button" className="job-card__company" onClick={openCompany}>
              <span>{job.company_name}</span>
            </button>
          </div>
          <Tooltip title={saved ? 'Bỏ lưu' : 'Lưu tin'}>
            <Button
              type="text"
              shape="circle"
              loading={saving}
              onClick={handleToggleSave}
              aria-label={saved ? 'Bỏ lưu tin' : 'Lưu tin'}
              icon={saved
                ? <HeartFilled style={{ color: 'var(--brick)', fontSize: 18 }} />
                : <HeartOutlined style={{ color: 'var(--ink-3)', fontSize: 18 }} />}
            />
          </Tooltip>
        </div>

        <div className="job-card__meta">
          <span><WalletOutlined /> {formatSalary(job)}</span>
          {job.location && <span><EnvironmentOutlined /> {job.location}</span>}
          <span className="job-card__chip">{JOB_TYPE_LABELS[job.job_type] || job.job_type}</span>
          {job.category_name && <span className="job-card__chip">{job.category_name}</span>}
        </div>

        {internship && <p className="job-card__internship">{internship}</p>}
        <SkillTags skills={job.skills} max={4} onSelect={onSkill} />

        <div className="job-card__foot">
          <span className="job-card__count">
            {reason ? <span className="job-card__reason">{reason}</span> : `${job.applicant_count || 0} hồ sơ đã nộp`}
          </span>
          {job.application_status ? (
            <span className={`job-card__status is-${job.application_status}`}>
              Bạn đã ứng tuyển: {APPLICATION_STATUS_LABELS[job.application_status] || job.application_status}
            </span>
          ) : closed ? (
            <span className="job-card__status is-closed">Đã đóng đơn</span>
          ) : onSelect ? (
            <Button
              size="small"
              type="primary"
              ghost
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/jobs/${job.id}?apply=1`); // apply=1: trang chi tiết mở sẵn form ứng tuyển
              }}
            >
              Ứng tuyển
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
