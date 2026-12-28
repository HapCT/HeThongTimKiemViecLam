const { pool } = require('../config/db');

// GET /api/stats/admin
exports.getAdminStats = async (req, res) => {
  try {
    const [[{ total_candidates }]] = await pool.query('SELECT COUNT(*) AS total_candidates FROM candidates');
    const [[{ total_companies }]] = await pool.query('SELECT COUNT(*) AS total_companies FROM companies');
    const [[{ total_jobs }]] = await pool.query('SELECT COUNT(*) AS total_jobs FROM jobs WHERE is_deleted = 0');
    const [[{ pending_jobs }]] = await pool.query("SELECT COUNT(*) AS pending_jobs FROM jobs WHERE status = 'pending' AND is_deleted = 0");
    const [[{ total_applications }]] = await pool.query('SELECT COUNT(*) AS total_applications FROM applications');
    const [[{ total_interviews }]] = await pool.query('SELECT COUNT(*) AS total_interviews FROM interviews');
    const [[{ active_internships }]] = await pool.query("SELECT COUNT(*) AS active_internships FROM internships WHERE status = 'active'");

    // Jobs by Category
    const [jobsByCategory] = await pool.query(`
      SELECT cat.name AS category_name, COUNT(j.id) AS job_count
      FROM categories cat
      LEFT JOIN jobs j ON cat.id = j.category_id AND j.is_deleted = 0
      GROUP BY cat.id, cat.name
      ORDER BY job_count DESC
    `);

    // Applications by status
    const [appsByStatus] = await pool.query(`
      SELECT status, COUNT(*) AS count
      FROM applications
      GROUP BY status
    `);

    // Recent jobs
    const [recentJobs] = await pool.query(`
      SELECT j.id, j.title, j.location, j.job_type, j.status, j.created_at, comp.name AS company_name
      FROM jobs j
      JOIN companies comp ON j.company_id = comp.id
      WHERE j.is_deleted = 0
      ORDER BY j.created_at DESC
      LIMIT 5
    `);

    // Recent applications
    const [recentApplications] = await pool.query(`
      SELECT a.id, a.status, a.applied_at,
             j.title AS job_title,
             c.full_name AS candidate_name,
             comp.name AS company_name
      FROM applications a
      JOIN jobs j ON a.job_id = j.id
      JOIN candidates c ON a.candidate_id = c.id
      JOIN companies comp ON j.company_id = comp.id
      ORDER BY a.applied_at DESC
      LIMIT 5
    `);

    res.json({
      success: true,
      data: {
        summary: {
          total_candidates,
          total_companies,
          total_jobs,
          pending_jobs,
          total_applications,
          total_interviews,
          active_internships
        },
        jobsByCategory,
        appsByStatus,
        recentJobs,
        recentApplications
      }
    });
  } catch (error) {
    console.error('getAdminStats error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy thống kê quản trị' });
  }
};

// GET /api/stats/company
exports.getCompanyStats = async (req, res) => {
  try {
    const companyId = req.user.company_id;
    if (!companyId) {
      return res.status(403).json({ success: false, message: 'Chỉ dành cho tài khoản công ty' });
    }

    const [[{ total_jobs }]] = await pool.query('SELECT COUNT(*) AS total_jobs FROM jobs WHERE company_id = ? AND is_deleted = 0', [companyId]);
    const [[{ active_jobs }]] = await pool.query("SELECT COUNT(*) AS active_jobs FROM jobs WHERE company_id = ? AND status = 'approved' AND is_deleted = 0", [companyId]);
    const [[{ total_applications }]] = await pool.query(
      'SELECT COUNT(a.id) AS total_applications FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ?',
      [companyId]
    );
    const [[{ pending_applications }]] = await pool.query(
      "SELECT COUNT(a.id) AS pending_applications FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ? AND a.status = 'submitted'",
      [companyId]
    );
    const [[{ total_interviews }]] = await pool.query(
      'SELECT COUNT(i.id) AS total_interviews FROM interviews i JOIN applications a ON i.application_id = a.id JOIN jobs j ON a.job_id = j.id WHERE j.company_id = ?',
      [companyId]
    );

    // Job applicant counts
    const [jobStats] = await pool.query(`
      SELECT j.id, j.title, j.view_count, j.status,
             (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applicants_count
      FROM jobs j
      WHERE j.company_id = ? AND j.is_deleted = 0
      ORDER BY j.created_at DESC
      LIMIT 10
    `, [companyId]);

    res.json({
      success: true,
      data: {
        summary: {
          total_jobs,
          active_jobs,
          total_applications,
          pending_applications,
          total_interviews
        },
        jobStats
      }
    });
  } catch (error) {
    console.error('getCompanyStats error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// GET /api/stats/public
exports.getPublicStats = async (req, res) => {
  try {
    const [[{ total_jobs }]] = await pool.query("SELECT COUNT(*) AS total_jobs FROM jobs WHERE status = 'approved' AND is_deleted = 0");
    const [[{ total_companies }]] = await pool.query('SELECT COUNT(*) AS total_companies FROM companies');
    const [[{ total_candidates }]] = await pool.query('SELECT COUNT(*) AS total_candidates FROM candidates');
    const [[{ total_applications }]] = await pool.query('SELECT COUNT(*) AS total_applications FROM applications');
    const [[{ accepted_count }]] = await pool.query("SELECT COUNT(*) AS accepted_count FROM applications WHERE status = 'accepted'");

    const rate = total_applications > 0 ? Math.round((accepted_count / total_applications) * 100) : 95;

    res.json({
      success: true,
      data: {
        total_jobs,
        total_companies,
        total_candidates,
        total_applications,
        acceptance_rate: rate
      }
    });
  } catch (error) {
    console.error('getPublicStats error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ---------- Biểu đồ theo thời gian (giai đoạn 4) ----------
const { parseWeeks, buildWeeks, countByWeek } = require('../services/weekBuckets');

const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

// GET /api/stats/company/trends?weeks=4|8|12 — mọi số liệu trong khoảng đã chọn (theo ngày nộp hồ sơ)
exports.getCompanyTrends = async (req, res) => {
  try {
    const companyId = req.user.company_id;
    if (!companyId) return res.status(403).json({ success: false, message: 'Chỉ dành cho tài khoản doanh nghiệp' });

    const weeks = parseWeeks(req.query.weeks);
    const weekList = buildWeeks(weeks);
    const from = weekList[0].start;

    const [apps] = await pool.query(
      `SELECT a.id, a.job_id, a.status, a.applied_at,
              EXISTS(SELECT 1 FROM interviews i WHERE i.application_id = a.id) AS had_interview,
              m.score AS match_score
       FROM applications a
       JOIN jobs j ON j.id = a.job_id
       LEFT JOIN cv_job_matches m ON m.cv_id = a.cv_id AND m.job_id = a.job_id
       WHERE j.company_id = ? AND a.applied_at >= ?`,
      [companyId, from]
    );

    // Phễu: mỗi bậc đếm số hồ sơ đã đi tới (hoặc qua) bậc đó
    const reachedView = apps.filter((a) => a.status !== 'submitted');
    const reachedInterview = apps.filter((a) => a.status === 'interview' || a.status === 'accepted' || Number(a.had_interview));
    const accepted = apps.filter((a) => a.status === 'accepted');
    const funnel = [
      { stage: 'submitted', label: 'Đã nộp', count: apps.length },
      { stage: 'viewed', label: 'Được xem', count: reachedView.length },
      { stage: 'interview', label: 'Phỏng vấn', count: reachedInterview.length },
      { stage: 'accepted', label: 'Trúng tuyển', count: accepted.length }
    ].map((s) => ({ ...s, share: pct(s.count, apps.length) }));

    const [jobs] = await pool.query(
      `SELECT j.id, j.title, j.status, j.view_count, j.deadline,
              (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) AS applications_all_time
       FROM jobs j
       WHERE j.company_id = ? AND j.is_deleted = 0 ORDER BY j.created_at DESC`,
      [companyId]
    );
    const jobRows = jobs.map((j) => {
      const own = apps.filter((a) => a.job_id === j.id);
      const scored = own.filter((a) => a.match_score !== null);
      return {
        id: j.id,
        title: j.title,
        status: j.status,
        deadline: j.deadline,
        view_count: j.view_count,
        applications: own.length, // trong khoảng đã chọn
        applications_all_time: Number(j.applications_all_time),
        // Lượt xem chỉ có số cộng dồn từ khi đăng tin, nên tỉ lệ nộp dùng tổng hồ sơ từ khi đăng tin cho cùng mẫu số
        apply_rate: pct(Number(j.applications_all_time), j.view_count),
        avg_match: scored.length ? Math.round(scored.reduce((s, a) => s + a.match_score, 0) / scored.length) : null,
        scored: scored.length
      };
    });

    const scoredAll = apps.filter((a) => a.match_score !== null);
    res.json({
      success: true,
      data: {
        weeks,
        from: weekList[0].key,
        applicationsByWeek: countByWeek(weekList, { applications: apps.map((a) => a.applied_at) }),
        funnel,
        jobs: jobRows,
        match: {
          scored: scoredAll.length,
          total: apps.length,
          average: scoredAll.length ? Math.round(scoredAll.reduce((s, a) => s + a.match_score, 0) / scoredAll.length) : null
        }
      }
    });
  } catch (error) {
    console.error('getCompanyTrends error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy số liệu thống kê' });
  }
};

// GET /api/stats/admin/trends?weeks=4|8|12
exports.getAdminTrends = async (req, res) => {
  try {
    const weeks = parseWeeks(req.query.weeks);
    const weekList = buildWeeks(weeks);
    const from = weekList[0].start;

    const [users] = await pool.query(
      "SELECT role, created_at FROM users WHERE role IN ('candidate', 'company') AND created_at >= ?",
      [from]
    );
    const [jobs] = await pool.query(
      `SELECT j.status, j.created_at, cat.name AS category_name
       FROM jobs j LEFT JOIN categories cat ON cat.id = j.category_id
       WHERE j.is_deleted = 0 AND j.created_at >= ?`,
      [from]
    );

    const byCategory = new Map();
    jobs.forEach((j) => {
      const name = j.category_name || 'Khác';
      byCategory.set(name, (byCategory.get(name) || 0) + 1);
    });
    const topCategories = [...byCategory.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'));

    const reviewed = jobs.filter((j) => j.status === 'approved' || j.status === 'rejected' || j.status === 'closed');
    const approved = jobs.filter((j) => j.status === 'approved' || j.status === 'closed');

    res.json({
      success: true,
      data: {
        weeks,
        from: weekList[0].key,
        signupsByWeek: countByWeek(weekList, {
          candidates: users.filter((u) => u.role === 'candidate').map((u) => u.created_at),
          companies: users.filter((u) => u.role === 'company').map((u) => u.created_at)
        }),
        jobsByWeek: countByWeek(weekList, { jobs: jobs.map((j) => j.created_at) }),
        topCategories,
        review: {
          total: jobs.length,
          pending: jobs.filter((j) => j.status === 'pending').length,
          approved: approved.length,
          rejected: jobs.filter((j) => j.status === 'rejected').length,
          approval_rate: pct(approved.length, reviewed.length)
        }
      }
    });
  } catch (error) {
    console.error('getAdminTrends error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server khi lấy số liệu thống kê' });
  }
};
