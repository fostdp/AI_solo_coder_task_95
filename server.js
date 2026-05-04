const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const db = require('./database');
const fs = require('fs');
const Jimp = require('jimp');
const PDFDocument = require('pdfkit');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'img-' + uniqueSuffix + ext);
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('只支持图片文件上传'));
    }
  }
});

async function compressImage(inputPath, outputPath, maxWidth = 1200, quality = 70) {
  try {
    const image = await Jimp.read(inputPath);
    
    if (image.getWidth() > maxWidth) {
      image.resize(maxWidth, Jimp.AUTO);
    }
    
    image.quality(quality);
    await image.writeAsync(outputPath);
    
    return true;
  } catch (err) {
    console.error('图片压缩失败:', err);
    return false;
  }
}

function normalizeSubjectName(name) {
  return name
    .trim()
    .replace(/[课科学目学]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function findSimilarSubjects(inputName, existingSubjects) {
  const normalizedInput = normalizeSubjectName(inputName);
  const matches = [];
  
  for (const subject of existingSubjects) {
    const normalizedExisting = normalizeSubjectName(subject.name);
    
    if (normalizedInput === normalizedExisting) {
      matches.push({
        ...subject,
        similarity: 100
      });
    } else if (normalizedInput.includes(normalizedExisting) || 
               normalizedExisting.includes(normalizedInput)) {
      matches.push({
        ...subject,
        similarity: 80
      });
    } else {
      const minLen = Math.min(normalizedInput.length, normalizedExisting.length);
      let commonChars = 0;
      for (let i = 0; i < minLen; i++) {
        if (normalizedInput[i] === normalizedExisting[i]) {
          commonChars++;
        }
      }
      const similarity = (commonChars / Math.max(normalizedInput.length, normalizedExisting.length)) * 100;
      
      if (similarity >= 50) {
        matches.push({
          ...subject,
          similarity: Math.round(similarity)
        });
      }
    }
  }
  
  return matches.sort((a, b) => b.similarity - a.similarity);
}

function migrateErrorFields(error) {
  if (error.review_count === undefined) error.review_count = 0;
  if (error.correct_count === undefined) error.correct_count = 0;
  if (error.mastered === undefined) error.mastered = false;
  if (error.last_reviewed_at === undefined) error.last_reviewed_at = null;
  if (error.review_history === undefined) error.review_history = [];
  return error;
}

function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

app.get('/api/subjects', (req, res) => {
  try {
    const data = db.read();
    const subjects = [...data.subjects]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json(subjects);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/subjects/check-similar', (req, res) => {
  try {
    const { name } = req.query;
    if (!name || !name.trim()) {
      return res.json({ similar: [] });
    }
    
    const data = db.read();
    const similar = findSimilarSubjects(name.trim(), data.subjects);
    
    res.json({ similar });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/subjects', (req, res) => {
  try {
    const { name, force } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: '科目名称不能为空' });
    }
    
    const trimmedName = name.trim();
    const data = db.read();
    
    if (!force) {
      const similar = findSimilarSubjects(trimmedName, data.subjects);
      if (similar.length > 0) {
        return res.status(409).json({ 
          error: '存在相似科目',
          similar: similar
        });
      }
    }
    
    if (data.subjects.find(s => s.name === trimmedName)) {
      return res.status(400).json({ error: '科目名称已存在' });
    }
    
    const id = db.getNextId('subjects');
    const newSubject = {
      id,
      name: trimmedName,
      created_at: db.getCurrentTime()
    };
    
    data.subjects.push(newSubject);
    db.write(data);
    
    res.json(newSubject);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/subjects/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const data = db.read();
    
    const hasErrors = data.errors.some(e => e.subject_id === id);
    if (hasErrors) {
      return res.status(400).json({ error: '该科目下还有错题，无法删除' });
    }
    
    const subjectIndex = data.subjects.findIndex(s => s.id === id);
    if (subjectIndex === -1) {
      return res.status(404).json({ error: '科目不存在' });
    }
    
    data.subjects.splice(subjectIndex, 1);
    db.write(data);
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/errors', (req, res) => {
  try {
    const { subject_id, keyword, page = 1, limit = 20, mastered } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const offset = (pageNum - 1) * limitNum;
    
    const data = db.read();
    let filteredErrors = [...data.errors];
    
    if (subject_id) {
      filteredErrors = filteredErrors.filter(e => e.subject_id === parseInt(subject_id));
    }
    
    if (mastered !== undefined && mastered !== '') {
      const isMastered = mastered === 'true';
      filteredErrors = filteredErrors.filter(e => {
        const error = migrateErrorFields(e);
        return error.mastered === isMastered;
      });
    }
    
    if (keyword && keyword.trim()) {
      const search = keyword.trim().toLowerCase();
      filteredErrors = filteredErrors.filter(e => {
        const question = (e.question || '').toLowerCase();
        const answer = (e.correct_answer || '').toLowerCase();
        const reason = (e.wrong_reason || '').toLowerCase();
        return question.includes(search) || 
               answer.includes(search) || 
               reason.includes(search);
      });
    }
    
    filteredErrors.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    const total = filteredErrors.length;
    const paginatedErrors = filteredErrors.slice(offset, offset + limitNum);
    
    const errorsWithSubject = paginatedErrors.map(error => {
      const subject = data.subjects.find(s => s.id === error.subject_id);
      const migratedError = migrateErrorFields(error);
      return {
        ...migratedError,
        subject_name: subject ? subject.name : null
      };
    });
    
    res.json({
      total,
      page: pageNum,
      limit: limitNum,
      data: errorsWithSubject
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/errors/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const data = db.read();
    
    const error = data.errors.find(e => e.id === id);
    
    if (!error) {
      return res.status(404).json({ error: '错题不存在' });
    }
    
    const subject = data.subjects.find(s => s.id === error.subject_id);
    const migratedError = migrateErrorFields(error);
    const errorWithSubject = {
      ...migratedError,
      subject_name: subject ? subject.name : null
    };
    
    res.json(errorWithSubject);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/errors', upload.single('image'), async (req, res) => {
  try {
    const { subject_id, question, correct_answer, wrong_reason } = req.body;
    let image_path = null;
    
    if (req.file) {
      const originalPath = req.file.path;
      const ext = path.extname(req.file.filename);
      const compressedFilename = `compressed-${Date.now()}${ext}`;
      const compressedPath = path.join(uploadDir, compressedFilename);
      
      const compressSuccess = await compressImage(originalPath, compressedPath);
      
      if (compressSuccess) {
        if (fs.existsSync(originalPath)) {
          fs.unlinkSync(originalPath);
        }
        image_path = `/uploads/${compressedFilename}`;
      } else {
        image_path = `/uploads/${req.file.filename}`;
      }
    }
    
    if (!subject_id) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(400).json({ error: '请选择科目' });
    }
    
    if (!question && !image_path) {
      if (image_path && fs.existsSync(path.join(__dirname, image_path))) {
        fs.unlinkSync(path.join(__dirname, image_path));
      }
      return res.status(400).json({ error: '请输入题目内容或上传图片' });
    }
    
    const data = db.read();
    const id = db.getNextId('errors');
    
    const newError = {
      id,
      subject_id: parseInt(subject_id),
      question: question || '',
      image_path,
      correct_answer: correct_answer || '',
      wrong_reason: wrong_reason || '',
      created_at: db.getCurrentTime(),
      review_count: 0,
      correct_count: 0,
      mastered: false,
      last_reviewed_at: null,
      review_history: []
    };
    
    data.errors.push(newError);
    db.write(data);
    
    const subject = data.subjects.find(s => s.id === newError.subject_id);
    const errorWithSubject = {
      ...newError,
      subject_name: subject ? subject.name : null
    };
    
    res.json(errorWithSubject);
  } catch (err) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    console.error('添加错题失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/errors/:id', upload.single('image'), async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { subject_id, question, correct_answer, wrong_reason, remove_image } = req.body;
    
    const data = db.read();
    const errorIndex = data.errors.findIndex(e => e.id === id);
    
    if (errorIndex === -1) {
      if (req.file && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
      return res.status(404).json({ error: '错题不存在' });
    }
    
    const existingError = migrateErrorFields(data.errors[errorIndex]);
    let image_path = existingError.image_path;
    
    if (remove_image === 'true' && existingError.image_path) {
      const oldPath = path.join(__dirname, existingError.image_path);
      if (fs.existsSync(oldPath)) {
        fs.unlinkSync(oldPath);
      }
      image_path = null;
    }
    
    if (req.file) {
      if (existingError.image_path && !remove_image) {
        const oldPath = path.join(__dirname, existingError.image_path);
        if (fs.existsSync(oldPath)) {
          fs.unlinkSync(oldPath);
        }
      }
      
      const originalPath = req.file.path;
      const ext = path.extname(req.file.filename);
      const compressedFilename = `compressed-${Date.now()}${ext}`;
      const compressedPath = path.join(uploadDir, compressedFilename);
      
      const compressSuccess = await compressImage(originalPath, compressedPath);
      
      if (compressSuccess) {
        if (fs.existsSync(originalPath)) {
          fs.unlinkSync(originalPath);
        }
        image_path = `/uploads/${compressedFilename}`;
      } else {
        image_path = `/uploads/${req.file.filename}`;
      }
    }
    
    const updateSubject = subject_id !== undefined ? parseInt(subject_id) : existingError.subject_id;
    const updateQuestion = question !== undefined ? question : existingError.question;
    const updateAnswer = correct_answer !== undefined ? correct_answer : existingError.correct_answer;
    const updateReason = wrong_reason !== undefined ? wrong_reason : existingError.wrong_reason;
    
    const updatedError = {
      ...existingError,
      subject_id: updateSubject,
      question: updateQuestion,
      image_path,
      correct_answer: updateAnswer,
      wrong_reason: updateReason
    };
    
    data.errors[errorIndex] = updatedError;
    db.write(data);
    
    const subject = data.subjects.find(s => s.id === updatedError.subject_id);
    const errorWithSubject = {
      ...updatedError,
      subject_name: subject ? subject.name : null
    };
    
    res.json(errorWithSubject);
  } catch (err) {
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    console.error('更新错题失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/errors/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const data = db.read();
    
    const errorIndex = data.errors.findIndex(e => e.id === id);
    
    if (errorIndex === -1) {
      return res.status(404).json({ error: '错题不存在' });
    }
    
    const error = data.errors[errorIndex];
    
    if (error.image_path) {
      const imagePath = path.join(__dirname, error.image_path);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }
    
    data.errors.splice(errorIndex, 1);
    db.write(data);
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/review/next', (req, res) => {
  try {
    const { subject_id, count = 10 } = req.query;
    const limit = parseInt(count);
    const data = db.read();
    
    let unmasteredErrors = data.errors.filter(e => {
      const error = migrateErrorFields(e);
      if (error.mastered) return false;
      if (subject_id && error.subject_id !== parseInt(subject_id)) return false;
      return true;
    });
    
    unmasteredErrors = shuffleArray(unmasteredErrors);
    const selectedErrors = unmasteredErrors.slice(0, limit);
    
    const errorsWithSubject = selectedErrors.map(error => {
      const subject = data.subjects.find(s => s.id === error.subject_id);
      const migratedError = migrateErrorFields(error);
      return {
        ...migratedError,
        subject_name: subject ? subject.name : null
      };
    });
    
    res.json({
      total: unmasteredErrors.length,
      count: errorsWithSubject.length,
      data: errorsWithSubject
    });
  } catch (err) {
    console.error('获取复习题失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/review/submit', (req, res) => {
  try {
    const { error_id, is_correct } = req.body;
    
    if (!error_id) {
      return res.status(400).json({ error: '请提供错题ID' });
    }
    
    const data = db.read();
    const errorIndex = data.errors.findIndex(e => e.id === parseInt(error_id));
    
    if (errorIndex === -1) {
      return res.status(404).json({ error: '错题不存在' });
    }
    
    const error = migrateErrorFields(data.errors[errorIndex]);
    const now = db.getCurrentTime();
    
    error.review_count += 1;
    if (is_correct) {
      error.correct_count += 1;
    }
    error.last_reviewed_at = now;
    error.review_history.push({
      is_correct,
      reviewed_at: now
    });
    
    if (is_correct && error.review_count >= 2) {
      const recentCorrect = error.review_history.slice(-2).every(h => h.is_correct);
      if (recentCorrect) {
        error.mastered = true;
      }
    }
    
    data.errors[errorIndex] = error;
    db.write(data);
    
    res.json({
      success: true,
      mastered: error.mastered,
      review_count: error.review_count,
      correct_count: error.correct_count
    });
  } catch (err) {
    console.error('提交复习结果失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/review/reset/:id', (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const data = db.read();
    
    const errorIndex = data.errors.findIndex(e => e.id === id);
    
    if (errorIndex === -1) {
      return res.status(404).json({ error: '错题不存在' });
    }
    
    const error = data.errors[errorIndex];
    error.review_count = 0;
    error.correct_count = 0;
    error.mastered = false;
    error.last_reviewed_at = null;
    error.review_history = [];
    
    db.write(data);
    
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/stats', (req, res) => {
  try {
    const data = db.read();
    
    const totalErrors = data.errors.length;
    let masteredCount = 0;
    let unmasteredCount = 0;
    let totalReviews = 0;
    let totalCorrect = 0;
    
    const subjectStats = {};
    
    data.errors.forEach(error => {
      const e = migrateErrorFields(error);
      
      if (e.mastered) masteredCount++;
      else unmasteredCount++;
      
      totalReviews += e.review_count;
      totalCorrect += e.correct_count;
      
      const subjectId = e.subject_id;
      if (!subjectStats[subjectId]) {
        const subject = data.subjects.find(s => s.id === subjectId);
        subjectStats[subjectId] = {
          subject_id: subjectId,
          subject_name: subject ? subject.name : '未分类',
          total: 0,
          mastered: 0,
          unmastered: 0,
          review_count: 0,
          correct_count: 0
        };
      }
      
      subjectStats[subjectId].total++;
      if (e.mastered) subjectStats[subjectId].mastered++;
      else subjectStats[subjectId].unmastered++;
      subjectStats[subjectId].review_count += e.review_count;
      subjectStats[subjectId].correct_count += e.correct_count;
    });
    
    const masteryRate = totalErrors > 0 ? Math.round((masteredCount / totalErrors) * 100) : 0;
    const overallAccuracy = totalReviews > 0 ? Math.round((totalCorrect / totalReviews) * 100) : 0;
    
    const history = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      let reviews = 0;
      let correct = 0;
      
      data.errors.forEach(error => {
        const e = migrateErrorFields(error);
        e.review_history.forEach(h => {
          if (h.reviewed_at.startsWith(dateStr)) {
            reviews++;
            if (h.is_correct) correct++;
          }
        });
      });
      
      history.push({
        date: dateStr,
        reviews,
        correct,
        accuracy: reviews > 0 ? Math.round((correct / reviews) * 100) : 0
      });
    }
    
    res.json({
      summary: {
        total_errors: totalErrors,
        mastered_count: masteredCount,
        unmastered_count: unmasteredCount,
        mastery_rate: masteryRate,
        total_reviews: totalReviews,
        total_correct: totalCorrect,
        overall_accuracy: overallAccuracy
      },
      subjects: Object.values(subjectStats),
      history: history
    });
  } catch (err) {
    console.error('获取统计失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/export/pdf', async (req, res) => {
  try {
    const { subject_id, mastered } = req.query;
    const data = db.read();
    
    let errors = [...data.errors];
    
    if (subject_id) {
      errors = errors.filter(e => e.subject_id === parseInt(subject_id));
    }
    
    if (mastered !== undefined && mastered !== '') {
      const isMastered = mastered === 'true';
      errors = errors.filter(e => {
        const error = migrateErrorFields(e);
        return error.mastered === isMastered;
      });
    }
    
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 40, bottom: 40, left: 40, right: 40 }
    });
    
    const fontPath = path.join(__dirname, 'public', 'fonts', 'NotoSansSC-Regular.ttf');
    if (fs.existsSync(fontPath)) {
      doc.registerFont('NotoSans', fontPath);
      doc.font('NotoSans');
    }
    
    doc.fontSize(24).text('错题本', { align: 'center' });
    doc.moveDown();
    
    const currentDate = new Date().toLocaleDateString('zh-CN');
    doc.fontSize(12).fillColor('#666').text(`生成时间: ${currentDate}`, { align: 'center' });
    doc.moveDown(2);
    
    doc.fontSize(14).fillColor('#333').text(`共 ${errors.length} 道错题`);
    doc.moveDown();
    
    const subjectName = (sid) => {
      const s = data.subjects.find(s => s.id === sid);
      return s ? s.name : '未分类';
    };
    
    errors.forEach((error, index) => {
      const e = migrateErrorFields(error);
      
      if (index > 0) {
        doc.addPage();
      }
      
      doc.fontSize(14).fillColor('#4a90d9')
         .text(`${index + 1}. ${subjectName(e.subject_id)}`);
      
      doc.moveDown();
      
      if (e.question) {
        doc.fontSize(12).fillColor('#333').text('题目:');
        doc.fontSize(11).fillColor('#444').text(e.question);
        doc.moveDown();
      }
      
      if (e.image_path) {
        const imagePath = path.join(__dirname, e.image_path);
        if (fs.existsSync(imagePath)) {
          try {
            doc.fontSize(12).fillColor('#333').text('题目图片:');
            doc.image(imagePath, { fit: [500, 300], align: 'left' });
            doc.moveDown();
          } catch (imgErr) {
            console.error('图片加载失败:', imgErr);
          }
        }
      }
      
      if (e.correct_answer) {
        doc.fontSize(12).fillColor('#27ae60').text('正确答案:');
        doc.fontSize(11).fillColor('#333').text(e.correct_answer);
        doc.moveDown();
      }
      
      if (e.wrong_reason) {
        doc.fontSize(12).fillColor('#e74c3c').text('错误原因:');
        doc.fontSize(11).fillColor('#333').text(e.wrong_reason);
        doc.moveDown();
      }
      
      doc.fontSize(10).fillColor('#999')
         .text(`复习: ${e.review_count}次 | 正确: ${e.correct_count}次 | ${e.mastered ? '已掌握' : '未掌握'}`);
      doc.moveDown();
      
      doc.strokeColor('#ccc').lineWidth(0.5)
         .moveTo(doc.page.margins.left, doc.y)
         .lineTo(doc.page.width - doc.page.margins.right, doc.y)
         .stroke();
    });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=错题本-${Date.now()}.pdf`);
    
    doc.pipe(res);
    doc.end();
    
  } catch (err) {
    console.error('导出PDF失败:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
