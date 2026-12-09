export const demoPassword = 'EduvDemo2026!';

const profiles = [
  ['linh', 'Nguyễn Thảo Linh', 'Gia sư Toán THCS và THPT', ['Toán', 'Vật lý'], 'both', 180000, 'Đại học Sư phạm TP.HCM', 5, 'Quận 3', 10.78258, 106.68489, 4.9, 28, 12],
  ['minh', 'Trần Đức Minh', 'Tiếng Anh giao tiếp và IELTS', ['Tiếng Anh', 'IELTS'], 'online', 220000, 'Đại học Ngoại thương, IELTS 8.0', 4, 'Bình Thạnh', 10.80089, 106.70985, 5, 19, 8],
  ['anh', 'Lê Ngọc Anh', 'Ngữ văn và kỹ năng viết', ['Ngữ văn'], 'both', 160000, 'Đại học Khoa học Xã hội và Nhân văn', 3, 'Quận 1', 10.77487, 106.70181, 4.9, 16, 6],
  ['huy', 'Phạm Quốc Huy', 'Vật lý và Toán luyện thi', ['Vật lý', 'Toán'], 'offline', 200000, 'Đại học Bách khoa TP.HCM', 6, 'Phú Nhuận', 10.79429, 106.67439, 4.8, 22, 9],
  ['mai', 'Võ Thanh Mai', 'Hóa học từ cơ bản đến nâng cao', ['Hóa học'], 'both', 175000, 'Đại học Khoa học Tự nhiên', 4, 'Tân Bình', 10.80309, 106.65397, 4.9, 13, 7],
  ['nam', 'Đỗ Hoàng Nam', 'Lập trình Scratch và Python', ['Tin học'], 'online', 190000, 'Đại học Công nghệ Thông tin', 4, 'Thủ Đức', 10.79415, 106.73318, 4.8, 12, 5],
];

export function seed(db, hashPassword) {
  const alreadySeeded = db.prepare("SELECT 1 FROM accounts WHERE id = 'demo-admin'").get();
  if (alreadySeeded) return;

  const account = db.prepare('INSERT INTO accounts (id, name, email, password_hash) VALUES (?, ?, ?, ?)');
  const learner = db.prepare('INSERT INTO users VALUES (?)');
  const tutor = db.prepare('INSERT INTO tutors VALUES (?)');
  const listing = db.prepare(`INSERT INTO listings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
  const conversation = db.prepare('INSERT INTO conversations (id, learner_id, tutor_id, updated_at) VALUES (?, ?, ?, ?)');
  const enrollment = db.prepare('INSERT INTO enrollments VALUES (?, 1, 1)');
  const now = Date.now();

  db.exec('BEGIN IMMEDIATE');
  try {
    account.run('demo-admin', 'Quản trị EduV', 'admin@eduv.test', hashPassword(demoPassword));
    db.prepare('INSERT INTO admins VALUES (?)').run('demo-admin');
    account.run('demo-learner', 'Minh An', 'hvien@eduv.test', hashPassword(demoPassword));
    learner.run('demo-learner');

    for (const [index, profile] of profiles.entries()) {
      const [id, name, title, subjects, mode, rate, qualification, experience, district, lat, lng, rating, reviews, count] = profile;
      account.run(id, name, `${id}@eduv.test`, hashPassword(demoPassword));
      tutor.run(id);
      listing.run(id, title, JSON.stringify(subjects), mode, rate, qualification, experience,
        `${name} có ${experience} năm kinh nghiệm giảng dạy và xây dựng lộ trình theo mục tiêu của từng học viên. Mỗi buổi học có phần ôn tập, thực hành và trao đổi để theo dõi tiến bộ.`,
        'TP. Hồ Chí Minh', district, lat, lng, index, rating, reviews, now - index);

      for (let i = 0; i < count; i++) {
        const student = `sample-${id}-${i + 1}`;
        account.run(student, `Học viên mẫu ${i + 1}`, `${student}@eduv.test`, '!');
        learner.run(student);
        conversation.run(`class-${student}`, student, id, now - 1000 - i);
        enrollment.run(`class-${student}`);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
