const { z } = require('zod');

/**
 * Middleware factory validate request data using Zod schema
 * @param {z.ZodSchema} schema 
 * @param {'body' | 'query' | 'params'} source 
 */
const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const fieldPath = firstIssue.path.join('.');
      const errorMessage = firstIssue.message || 'Dữ liệu không hợp lệ';
      return res.status(400).json({
        success: false,
        message: fieldPath ? `${fieldPath}: ${errorMessage}` : errorMessage,
        errors: result.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message
        }))
      });
    }
    // Gán dữ liệu đã validate & transform lại vào req[source]
    req[source] = result.data;
    next();
  };
};

// Ảnh chỉ nhận link http(s) hoặc ảnh hệ thống đã lưu; chặn javascript:, data:... và ký tự phá HTML
const IMAGE_URL = /^(https?:\/\/|\/uploads\/images\/)[^\s"'<>`]*$/i;
const imageUrlField = z.union([
  z.literal(''),
  z.string().trim().max(500, 'Đường dẫn ảnh quá dài').regex(IMAGE_URL, 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://')
]).nullable().optional();
// Chuỗi tuỳ chọn có giới hạn độ dài theo cột DB
const optText = (max, label) => z.string().trim().max(max, `${label} tối đa ${max} ký tự`).nullable().optional();

// 1. Auth Schemas
const authSchemas = {
  // PUT /auth/profile: một schema cho cả sinh viên và doanh nghiệp, controller chỉ đọc trường của vai trò mình
  updateProfile: z.object({
    // Sinh viên
    full_name: z.string().trim().min(1, 'Họ tên không được để trống').max(150, 'Họ tên tối đa 150 ký tự').nullable().optional(),
    university: optText(200, 'Tên trường'),
    major: optText(200, 'Chuyên ngành'),
    bio: optText(2000, 'Giới thiệu'),
    avatar_url: imageUrlField,
    is_discoverable: z.union([z.boolean(), z.literal(0), z.literal(1)]).optional(),
    // Doanh nghiệp
    name: z.string().trim().min(1, 'Tên doanh nghiệp không được để trống').max(255, 'Tên doanh nghiệp tối đa 255 ký tự').nullable().optional(),
    tax_code: optText(20, 'Mã số thuế'),
    industry: optText(150, 'Lĩnh vực'),
    size: optText(50, 'Quy mô'),
    website: z.union([
      z.literal(''),
      z.string().trim().max(255, 'Website tối đa 255 ký tự').regex(/^https?:\/\/[^\s"'<>`]+$/i, 'Website phải bắt đầu bằng http:// hoặc https://')
    ]).nullable().optional(),
    description: optText(5000, 'Mô tả'),
    logo_url: imageUrlField,
    // Chung
    phone: optText(20, 'Số điện thoại'),
    address: optText(255, 'Địa chỉ')
  }).passthrough(),

  login: z.object({
    email: z.string({ error: 'Vui lòng nhập email' }).email('Email không đúng định dạng'),
    password: z.string({ error: 'Vui lòng nhập mật khẩu' }).min(1, 'Mật khẩu không được để trống')
  }),

  register: z.object({
    email: z.string({ error: 'Vui lòng nhập email' }).email('Email không đúng định dạng'),
    password: z.string({ error: 'Vui lòng nhập mật khẩu' }).min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
    role: z.enum(['candidate', 'company'], {
      error: 'Vai trò phải là candidate hoặc company'
    }).default('candidate'),
    // Tên trường khớp với payload của web/mobile và authController.register
    fullName: z.string().trim().optional(),
    companyName: z.string().trim().optional(),
    phone: z.string().nullish(),
    university: z.string().nullish(),
    major: z.string().nullish(),
    taxCode: z.string().nullish(),
    website: z.string().nullish(),
    address: z.string().nullish()
  }).superRefine((data, ctx) => {
    if (data.role === 'candidate' && !data.fullName) {
      ctx.addIssue({
        code: 'custom',
        path: ['fullName'],
        message: 'Vui lòng nhập họ và tên ứng viên'
      });
    }
    if (data.role === 'company' && !data.companyName) {
      ctx.addIssue({
        code: 'custom',
        path: ['companyName'],
        message: 'Vui lòng nhập tên công ty/doanh nghiệp'
      });
    }
  }),

  changePassword: z.object({
    currentPassword: z.string({ error: 'Vui lòng nhập mật khẩu hiện tại' }).min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z.string({ error: 'Vui lòng nhập mật khẩu mới' }).min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự')
  })
};

// 2. Job Schemas
// Các trường khớp với cột bảng jobs trong job_system.sql và jobController
const JOB_TYPES = ['internship', 'full_time', 'part_time'];
const JOB_STATUSES = ['pending', 'approved', 'rejected', 'closed'];
const optionalNumber = z.coerce.number().nullish();

// Số nguyên trong khoảng, hoặc null để xoá trống
const optInt = (min, max, label) => {
  const message = `${label} phải là số nguyên từ ${min} đến ${max}`;
  return z.coerce.number({ error: message }).int(message).min(min, message).max(max, message).nullish();
};
// Bỏ mục trống và mục trùng (không phân biệt hoa thường), giữ cách viết của mục đầu tiên
const uniqueSkills = (list) => {
  const seen = new Map();
  for (const skill of list) if (skill && !seen.has(skill.toLowerCase())) seen.set(skill.toLowerCase(), skill);
  return [...seen.values()];
};

const jobFields = {
  // Thông tin thực tập (controller xoá trống nếu tin không phải thực tập)
  duration_months: optInt(1, 12, 'Thời lượng thực tập (tháng)'),
  start_date: z.iso.date('Ngày bắt đầu phải có dạng YYYY-MM-DD').nullish(),
  sessions_per_week: optInt(1, 12, 'Số buổi mỗi tuần'),
  supports_report: z.union([z.boolean(), z.literal(0), z.literal(1)], { error: 'Hỗ trợ báo cáo phải là có hoặc không' }).nullish(),
  skills: z.array(z.string().trim().max(40, 'Mỗi kỹ năng tối đa 40 ký tự').transform((s) => s.replace(/\s+/g, ' ')), { error: 'Kỹ năng phải là một danh sách' })
    .transform(uniqueSkills)
    .pipe(z.array(z.string()).max(8, 'Tối đa 8 kỹ năng'))
    .nullish(),
  requirements: z.string().nullish(),
  benefits: z.string().nullish(),
  location: z.string().nullish(),
  category_id: optionalNumber,
  salary_min: optionalNumber,
  salary_max: optionalNumber,
  salary_negotiable: z.union([z.boolean(), z.number()]).optional(),
  quantity: optionalNumber,
  deadline: z.string().nullish(),
  company_id: optionalNumber,
  status: z.enum(JOB_STATUSES).optional()
};

const jobSchemas = {
  createJob: z.object({
    title: z.string({ error: 'Vui lòng nhập tiêu đề tin tuyển dụng' }).min(3, 'Tiêu đề phải có ít nhất 3 ký tự'),
    description: z.string({ error: 'Vui lòng nhập mô tả công việc' }).min(10, 'Mô tả công việc phải có ít nhất 10 ký tự'),
    job_type: z.enum(JOB_TYPES, { error: 'Loại hình công việc không hợp lệ' }).default('internship'),
    ...jobFields
  }),

  updateJob: z.object({
    title: z.string().min(3, 'Tiêu đề phải có ít nhất 3 ký tự').optional(),
    description: z.string().min(10, 'Mô tả phải có ít nhất 10 ký tự').optional(),
    job_type: z.enum(JOB_TYPES, { error: 'Loại hình công việc không hợp lệ' }).optional(),
    ...jobFields
  }),

  updateJobStatus: z.object({
    status: z.enum(JOB_STATUSES, {
      error: 'Vui lòng chọn trạng thái tin tuyển dụng'
    }),
    reject_reason: z.string().nullish()
  })
};

// 3. Application Schemas
const applicationSchemas = {
  applyJob: z.object({
    job_id: z.coerce.number({ error: 'Vui lòng chọn việc làm để nộp' }).positive('ID việc làm không hợp lệ'),
    cv_id: z.coerce.number({ error: 'Vui lòng chọn CV để nộp' }).positive('ID CV không hợp lệ'),
    cover_letter: z.string().optional().nullable()
  }),

  updateStatus: z.object({
    status: z.enum(['submitted', 'viewed', 'interview', 'accepted', 'rejected'], {
      error: 'Vui lòng chọn trạng thái ứng tuyển hợp lệ'
    }),
    note: z.string().optional().nullable()
  })
};

// 4. Interview Schemas
const interviewSchemas = {
  scheduleInterview: z.object({
    application_id: z.coerce.number({ error: 'Vui lòng chọn đơn ứng tuyển' }).positive('ID đơn ứng tuyển không hợp lệ'),
    scheduled_at: z.string({ error: 'Vui lòng chọn thời gian phỏng vấn' }).min(1, 'Thời gian phỏng vấn không được để trống'),
    format: z.enum(['online', 'offline']).optional().default('online'),
    location: z.string({ error: 'Vui lòng cung cấp link hoặc địa điểm phỏng vấn' }).min(1, 'Địa điểm hoặc liên kết phỏng vấn không được để trống'),
    note: z.string().optional().nullable()
  }),

  updateStatus: z.object({
    status: z.enum(['scheduled', 'confirmed', 'declined', 'cancelled', 'done'], {
      error: 'Vui lòng chọn trạng thái phỏng vấn'
    }),
    note: z.string().optional().nullable()
  })
};

// 5. Review Schemas
const reviewSchemas = {
  addReview: z.object({
    rating: z.union([z.number(), z.string()]).transform((val, ctx) => {
      const parsed = typeof val === 'string' ? Number(val) : val;
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Điểm đánh giá phải là số nguyên từ 1 đến 5'
        });
        return z.NEVER;
      }
      return parsed;
    }),
    comment: z.string({ error: 'Vui lòng nhập nhận xét' })
      .min(5, 'Nhận xét phải có ít nhất 5 ký tự')
      .max(1000, 'Nhận xét không được vượt quá 1000 ký tự')
  })
};

// 6. CV Schemas
const cvSchemas = {
  createCV: z.object({
    title: z.string({ error: 'Vui lòng nhập tiêu đề CV' }).min(1, 'Tiêu đề CV không được để trống'),
    content: z.union([z.string(), z.record(z.any())]).optional().nullable(),
    is_default: z.union([z.boolean(), z.number()]).optional().default(0)
  }),

  updateCV: z.object({
    title: z.string().min(1, 'Tiêu đề CV không được để trống').optional(),
    content: z.union([z.string(), z.record(z.any())]).optional().nullable(),
    is_default: z.union([z.boolean(), z.number()]).optional()
  })
};

// Admin đánh dấu đối tác của khoa
const adminSchemas = {
  createLecturer: z.object({
    email: z.string({ error: 'Vui lòng nhập email' }).trim().toLowerCase().email('Email không đúng định dạng').max(255, 'Email quá dài'),
    password: z.string({ error: 'Vui lòng nhập mật khẩu' }).min(6, 'Mật khẩu phải có ít nhất 6 ký tự'),
    full_name: z.string({ error: 'Vui lòng nhập họ tên' }).trim().min(1, 'Vui lòng nhập họ tên').max(150, 'Họ tên tối đa 150 ký tự'),
    department: optText(150, 'Bộ môn'),
    phone: optText(20, 'Số điện thoại')
  }),
  partner: z.object({
    is_partner: z.boolean({ error: 'is_partner phải là true hoặc false' }),
    partner_since: z.coerce.number().int('Năm ký phải là số nguyên')
      .min(2000, 'Năm ký từ 2000 trở đi')
      .max(new Date().getFullYear(), 'Năm ký không được ở tương lai')
      .optional().nullable(),
    partner_note: z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự').optional().nullable()
  })
};

// Lời mời ứng tuyển
const invitationSchemas = {
  create: z.object({
    job_id: z.coerce.number({ error: 'Vui lòng chọn tin tuyển dụng' }).int().positive('Vui lòng chọn tin tuyển dụng'),
    candidate_id: z.coerce.number({ error: 'Thiếu sinh viên' }).int().positive('Thiếu sinh viên'),
    message: z.string().trim().max(500, 'Lời nhắn tối đa 500 ký tự').optional().nullable()
  }),
  respond: z.object({
    status: z.enum(['accepted', 'declined'], { error: 'Trạng thái phải là accepted hoặc declined' })
  })
};

// 7. Chatbot Schemas
const chatbotSchemas = {
  chat: z.object({
    messages: z.array(
      z.object({
        role: z.enum(['user', 'model'], { error: 'role phải là user hoặc model' }),
        text: z.string({ error: 'Vui lòng nhập tin nhắn' })
          .trim()
          .min(1, 'Tin nhắn không được để trống')
          .max(1000, 'Tin nhắn không được vượt quá 1000 ký tự')
      }),
      { error: 'Thiếu danh sách tin nhắn' }
    )
      .min(1, 'Thiếu danh sách tin nhắn')
      .max(20, 'Hội thoại quá dài, vui lòng bắt đầu cuộc trò chuyện mới')
      .refine((msgs) => msgs[msgs.length - 1].role === 'user', 'Tin nhắn cuối phải là của người dùng')
  })
};

// 8. AI chấm độ phù hợp CV - tin
const matchSchemas = {
  check: z.object({
    job_id: z.coerce.number({ error: 'Thiếu tin tuyển dụng' }).int().positive('Tin tuyển dụng không hợp lệ'),
    cv_id: z.coerce.number({ error: 'Vui lòng chọn CV' }).int().positive('CV không hợp lệ')
  })
};

// 9. Nhắn tin
const conversationSchemas = {
  start: z.object({
    application_id: z.coerce.number({ error: 'Thiếu hồ sơ ứng tuyển' }).int().positive('Hồ sơ ứng tuyển không hợp lệ')
  }),
  send: z.object({
    body: z.string({ error: 'Vui lòng nhập tin nhắn' })
      .trim()
      .min(1, 'Tin nhắn không được để trống')
      .max(2000, 'Tin nhắn tối đa 2000 ký tự')
  })
};

// 10. Cảnh báo việc mới
const optionalText = (max) => z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
  z.string().trim().max(max, `Tối đa ${max} ký tự`).nullable().optional()
);
const optionalInt = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.coerce.number().int().nonnegative().nullable().optional()
);
const jobAlertSchemas = {
  create: z.object({
    keyword: optionalText(100),
    location: optionalText(100),
    job_type: z.preprocess((v) => (v === '' ? null : v), z.enum(['full_time', 'part_time', 'internship']).nullable().optional()),
    category_id: optionalInt,
    min_salary: optionalInt,
    max_salary: optionalInt
  }).refine(
    (a) => ['keyword', 'location', 'job_type', 'category_id', 'min_salary', 'max_salary'].some((k) => a[k] !== null && a[k] !== undefined),
    'Chọn ít nhất một điều kiện (từ khoá, địa điểm, loại hình, ngành hoặc mức lương)'
  ),
  update: z.object({
    is_active: z.boolean({ error: 'is_active phải là true hoặc false' })
  })
};

// 11. Kỳ thực tập
const requiredText = (max, label) => z.string({ error: `Vui lòng nhập ${label}` }).trim().min(1, `Vui lòng nhập ${label}`).max(max, `Tối đa ${max} ký tự`);
const scoreField = z.number({ error: 'Vui lòng nhập điểm' }).min(0, 'Điểm từ 0 đến 10').max(10, 'Điểm từ 0 đến 10').multipleOf(0.5, 'Điểm lẻ đến 0,5');
const internshipSchemas = {
  confirm: z.object({
    start_date: z.iso.date('Vui lòng chọn ngày bắt đầu'),
    duration_months: z.number().int().min(1, 'Thời lượng từ 1 đến 12 tháng').max(12, 'Thời lượng từ 1 đến 12 tháng').nullable().optional()
  }),
  log: z.object({ content: requiredText(5000, 'nội dung nhật ký') }),
  feedback: z.object({ feedback: requiredText(1000, 'nhận xét') }),
  evaluate: z.object({ score: scoreField, comment: requiredText(2000, 'nhận xét') }),
  grade: z.object({ score: scoreField, comment: optText(2000, 'Nhận xét') }),
  stop: z.object({ reason: requiredText(500, 'lý do dừng') }),
  assign: z.object({
    internship_ids: z.array(z.number().int().positive(), { error: 'Vui lòng chọn sinh viên' }).min(1, 'Vui lòng chọn sinh viên').max(200, 'Phân tối đa 200 sinh viên một lần'),
    lecturer_id: z.number({ error: 'Vui lòng chọn giảng viên' }).int().positive().nullable() // null: bỏ phân công
  })
};

const categorySchema = z.object({ name: requiredText(150, 'tên ngành nghề') });

// Mã trên đường dẫn (/:id, /:jobId...) phải là số nguyên dương, nếu không MySQL báo lỗi và API trả 500
const numericParam = (req, res, next, value) => (
  /^\d{1,10}$/.test(value) ? next() : res.status(400).json({ success: false, message: 'Mã không hợp lệ' })
);

module.exports = {
  validate,
  numericParam,
  categorySchema,
  internshipSchemas,
  matchSchemas,
  jobAlertSchemas,
  conversationSchemas,
  authSchemas,
  jobSchemas,
  applicationSchemas,
  interviewSchemas,
  reviewSchemas,
  cvSchemas,
  chatbotSchemas,
  invitationSchemas,
  adminSchemas
};
