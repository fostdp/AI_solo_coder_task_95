const API_BASE = '';
const STORAGE_KEY_SCROLL = 'error-collection-scroll';
const STORAGE_KEY_STATE = 'error-collection-state';

const state = {
  subjects: [],
  errors: [],
  currentPage: 1,
  totalPages: 1,
  hasMore: false,
  currentSubjectFilter: '',
  currentMasteredFilter: '',
  currentKeyword: '',
  editingErrorId: null,
  selectedFile: null,
  removeImage: false,
  reviewQuestions: [],
  currentReviewIndex: 0,
  currentError: null
};

const elements = {
  errorList: document.getElementById('error-list'),
  emptyState: document.getElementById('empty-state'),
  loadMore: document.getElementById('load-more'),
  btnLoadMore: document.getElementById('btn-load-more'),
  searchInput: document.getElementById('search-input'),
  btnClearSearch: document.getElementById('btn-clear-search'),
  subjectFilter: document.getElementById('subject-filter'),
  masteredFilter: document.getElementById('mastered-filter'),
  btnSubjects: document.getElementById('btn-subjects'),
  btnAdd: document.getElementById('btn-add'),
  btnStats: document.getElementById('btn-stats'),
  btnReview: document.getElementById('btn-review'),
  btnExport: document.getElementById('btn-export'),
  modalSubjects: document.getElementById('modal-subjects'),
  modalError: document.getElementById('modal-error'),
  modalDetail: document.getElementById('modal-detail'),
  modalReview: document.getElementById('modal-review'),
  modalStats: document.getElementById('modal-stats'),
  modalExport: document.getElementById('modal-export'),
  errorModalTitle: document.getElementById('error-modal-title'),
  subjectList: document.getElementById('subject-list'),
  newSubjectName: document.getElementById('new-subject-name'),
  btnAddSubject: document.getElementById('btn-add-subject'),
  errorForm: document.getElementById('error-form'),
  errorId: document.getElementById('error-id'),
  errorSubject: document.getElementById('error-subject'),
  errorQuestion: document.getElementById('error-question'),
  errorCorrectAnswer: document.getElementById('error-correct-answer'),
  errorWrongReason: document.getElementById('error-wrong-reason'),
  errorImage: document.getElementById('error-image'),
  uploadPreview: document.getElementById('upload-preview'),
  existingImage: document.getElementById('existing-image'),
  currentImage: document.getElementById('current-image'),
  changeImage: document.getElementById('change-image'),
  removeImage: document.getElementById('remove-image'),
  btnEdit: document.getElementById('btn-edit'),
  btnDelete: document.getElementById('btn-delete'),
  btnResetReview: document.getElementById('btn-reset-review'),
  detailContent: document.getElementById('detail-content'),
  reviewContent: document.getElementById('review-content'),
  reviewCurrent: document.getElementById('review-current'),
  reviewTotal: document.getElementById('review-total'),
  reviewSubjectSelect: document.getElementById('review-subject-select'),
  reviewSubjectName: document.getElementById('review-subject-name'),
  reviewProgressText: document.getElementById('review-progress-text'),
  reviewQuestionContent: document.getElementById('review-question-content'),
  reviewAnswerContent: document.getElementById('review-answer-content'),
  reviewQuestionArea: document.getElementById('review-question-area'),
  reviewAnswerArea: document.getElementById('review-answer-area'),
  btnShowAnswer: document.getElementById('btn-show-answer'),
  btnWrong: document.getElementById('btn-wrong'),
  btnCorrect: document.getElementById('btn-correct'),
  exportSubject: document.getElementById('export-subject'),
  exportMastered: document.getElementById('export-mastered'),
  btnDoExport: document.getElementById('btn-do-export'),
  toast: document.getElementById('toast')
};

function showToast(message, type = 'success') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type} show`;
  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

function openModal(modalId) {
  saveScrollPosition();
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('active');
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
  }
  setTimeout(restoreScrollPosition, 100);
}

async function fetchAPI(endpoint, options = {}) {
  const url = `${API_BASE}/api${endpoint}`;
  const response = await fetch(url, options);
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error || '请求失败');
  }
  return response.json();
}

async function compressImage(file, maxWidth = 1200, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = function(e) {
      const img = new Image();
      img.onload = function() {
        let width = img.width;
        let height = img.height;
        
        if (width > maxWidth) {
          height = Math.round(height * maxWidth / width);
          width = maxWidth;
        }
        
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        
        canvas.toBlob(function(blob) {
          if (blob) {
            const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, '') + '.jpg', {
              type: 'image/jpeg',
              lastModified: Date.now()
            });
            resolve(compressedFile);
          } else {
            resolve(file);
          }
        }, 'image/jpeg', quality);
      };
      img.onerror = function() {
        reject(new Error('图片加载失败'));
      };
      img.src = e.target.result;
    };
    reader.onerror = function() {
      reject(new Error('文件读取失败'));
    };
    reader.readAsDataURL(file);
  });
}

async function checkSimilarSubjects(name) {
  try {
    const result = await fetchAPI(`/subjects/check-similar?name=${encodeURIComponent(name)}`);
    return result.similar || [];
  } catch (error) {
    console.error('检查相似科目失败:', error);
    return [];
  }
}

function showSimilarSubjectsModal(similarSubjects, inputName) {
  return new Promise((resolve) => {
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.innerHTML = `
      <div class="modal-content">
        <div class="modal-header">
          <h2>发现相似科目</h2>
          <button class="btn-close" id="modal-similar-close">&times;</button>
        </div>
        <div class="modal-body">
          <p style="margin-bottom: 16px; color: var(--text-secondary);">
            你输入的 "<strong>${escapeHtml(inputName)}</strong>" 与以下科目相似，是否选择已有的？
          </p>
          <div style="display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px;">
            ${similarSubjects.map(s => `
              <button class="similar-subject-btn" data-id="${s.id}" data-name="${escapeHtml(s.name)}" style="
                padding: 14px 16px;
                border: 1px solid var(--border-color);
                background: var(--bg-white);
                border-radius: var(--radius-md);
                text-align: left;
                cursor: pointer;
                transition: var(--transition);
                display: flex;
                justify-content: space-between;
                align-items: center;
              ">
                <span style="font-size: 15px; font-weight: 500;">${escapeHtml(s.name)}</span>
                <span style="font-size: 12px; color: var(--text-secondary);">相似度: ${s.similarity}%</span>
              </button>
            `).join('')}
          </div>
          <div style="display: flex; gap: 12px;">
            <button id="btn-use-existing" class="btn-cancel" style="flex: 1;">
              选择已有科目
            </button>
            <button id="btn-create-new" class="btn-primary" style="flex: 1;">
              仍要创建新科目
            </button>
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(modal);
    
    let selectedSubject = null;
    let useNew = false;
    
    function cleanup() {
      modal.remove();
    }
    
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        cleanup();
        resolve({ useNew: false, subject: null });
      }
    });
    
    document.getElementById('modal-similar-close').addEventListener('click', () => {
      cleanup();
      resolve({ useNew: false, subject: null });
    });
    
    modal.querySelectorAll('.similar-subject-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.querySelectorAll('.similar-subject-btn').forEach(b => {
          b.style.borderColor = 'var(--border-color)';
          b.style.background = 'var(--bg-white)';
        });
        btn.style.borderColor = 'var(--primary-color)';
        btn.style.background = 'rgba(74, 144, 217, 0.05)';
        selectedSubject = {
          id: parseInt(btn.dataset.id),
          name: btn.dataset.name
        };
      });
    });
    
    document.getElementById('btn-use-existing').addEventListener('click', () => {
      cleanup();
      if (selectedSubject) {
        resolve({ useNew: false, subject: selectedSubject });
      } else {
        showToast('请先选择一个科目', 'error');
      }
    });
    
    document.getElementById('btn-create-new').addEventListener('click', () => {
      cleanup();
      resolve({ useNew: true, subject: null });
    });
  });
}

function saveScrollPosition() {
  const scrollData = {
    scrollY: window.scrollY,
    subjectFilter: state.currentSubjectFilter,
    masteredFilter: state.currentMasteredFilter,
    keyword: state.currentKeyword,
    page: state.currentPage,
    timestamp: Date.now()
  };
  localStorage.setItem(STORAGE_KEY_SCROLL, JSON.stringify(scrollData));
}

function restoreScrollPosition() {
  const saved = localStorage.getItem(STORAGE_KEY_SCROLL);
  if (saved) {
    try {
      const data = JSON.parse(saved);
      const now = Date.now();
      if (now - data.timestamp < 5 * 60 * 1000) {
        window.scrollTo({
          top: data.scrollY,
          behavior: 'auto'
        });
      }
    } catch (e) {
      console.error('恢复滚动位置失败:', e);
    }
  }
}

async function loadSubjects() {
  try {
    state.subjects = await fetchAPI('/subjects');
    renderSubjectFilter();
    renderSubjectList();
    renderErrorSubjectSelect();
    renderReviewSubjectSelect();
    renderExportSubjectSelect();
  } catch (error) {
    console.error('加载科目失败:', error);
    showToast('加载科目失败', 'error');
  }
}

async function loadErrors(refresh = false) {
  if (refresh) {
    saveScrollPosition();
    state.currentPage = 1;
    state.errors = [];
  }

  const params = new URLSearchParams({
    page: state.currentPage,
    limit: 20
  });

  if (state.currentSubjectFilter) {
    params.append('subject_id', state.currentSubjectFilter);
  }
  
  if (state.currentMasteredFilter) {
    params.append('mastered', state.currentMasteredFilter);
  }

  if (state.currentKeyword) {
    params.append('keyword', state.currentKeyword);
  }

  try {
    const result = await fetchAPI(`/errors?${params}`);
    state.errors = refresh ? result.data : [...state.errors, ...result.data];
    state.hasMore = state.currentPage * 20 < result.total;
    state.totalPages = Math.ceil(result.total / 20);
    renderErrorList();
    
    if (refresh) {
      setTimeout(restoreScrollPosition, 100);
    }
  } catch (error) {
    console.error('加载错题失败:', error);
    showToast('加载错题失败', 'error');
  }
}

function renderSubjectFilter() {
  elements.subjectFilter.innerHTML = '<option value="">全部科目</option>';
  state.subjects.forEach(subject => {
    const option = document.createElement('option');
    option.value = subject.id;
    option.textContent = subject.name;
    if (subject.id == state.currentSubjectFilter) {
      option.selected = true;
    }
    elements.subjectFilter.appendChild(option);
  });
}

function renderReviewSubjectSelect() {
  elements.reviewSubjectSelect.innerHTML = '<option value="">全部科目</option>';
  state.subjects.forEach(subject => {
    const option = document.createElement('option');
    option.value = subject.id;
    option.textContent = subject.name;
    elements.reviewSubjectSelect.appendChild(option);
  });
}

function renderExportSubjectSelect() {
  elements.exportSubject.innerHTML = '<option value="">全部科目</option>';
  state.subjects.forEach(subject => {
    const option = document.createElement('option');
    option.value = subject.id;
    option.textContent = subject.name;
    elements.exportSubject.appendChild(option);
  });
}

function renderErrorSubjectSelect() {
  elements.errorSubject.innerHTML = '<option value="">请选择科目</option>';
  state.subjects.forEach(subject => {
    const option = document.createElement('option');
    option.value = subject.id;
    option.textContent = subject.name;
    elements.errorSubject.appendChild(option);
  });
}

function renderSubjectList() {
  if (state.subjects.length === 0) {
    elements.subjectList.innerHTML = `
      <div class="empty-state" style="padding: 30px 20px;">
        <div class="empty-icon">📚</div>
        <p>还没有科目</p>
      </div>
    `;
    return;
  }

  elements.subjectList.innerHTML = state.subjects.map(subject => `
    <div class="subject-item">
      <span class="subject-name">${escapeHtml(subject.name)}</span>
      <button class="subject-delete" data-id="${subject.id}">删除</button>
    </div>
  `).join('');
}

function renderErrorList() {
  if (state.errors.length === 0) {
    elements.errorList.style.display = 'none';
    elements.emptyState.style.display = 'flex';
    elements.loadMore.style.display = 'none';
    return;
  }

  elements.errorList.style.display = 'flex';
  elements.emptyState.style.display = 'none';
  elements.loadMore.style.display = state.hasMore ? 'block' : 'none';

  elements.errorList.innerHTML = state.errors.map(error => {
    const subjectName = error.subject_name || '未分类';
    const date = formatDate(error.created_at);
    const questionPreview = error.question ? truncateText(error.question, 100) : '(图片题目)';
    const answerPreview = error.correct_answer ? truncateText(error.correct_answer, 50) : '';
    const hasImage = error.image_path;
    const isMastered = error.mastered;
    const reviewCount = error.review_count || 0;
    const correctCount = error.correct_count || 0;

    return `
      <div class="error-card ${isMastered ? 'mastered' : ''}" data-id="${error.id}">
        <div class="error-header">
          <span class="error-subject">${escapeHtml(subjectName)}</span>
          <span class="error-time">${date}</span>
        </div>
        <div class="error-question">${escapeHtml(questionPreview)}</div>
        ${answerPreview ? `
          <div class="error-answer">
            <span class="error-answer-label">答案:</span>
            ${escapeHtml(answerPreview)}
          </div>
        ` : ''}
        ${hasImage ? `
          <div class="error-images">
            <img class="error-thumbnail" src="${error.image_path}" alt="题目图片">
          </div>
        ` : ''}
        ${reviewCount > 0 ? `
          <div class="error-stats">
            <span>📖 复习: ${reviewCount}次</span>
            <span>✅ 正确: ${correctCount}次</span>
            ${isMastered ? '<span style="color: var(--success-color);">✓ 已掌握</span>' : ''}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

function renderDetail(error) {
  const subjectName = error.subject_name || '未分类';
  const date = formatDate(error.created_at);
  const reviewCount = error.review_count || 0;
  const correctCount = error.correct_count || 0;
  const isMastered = error.mastered;

  let html = `
    <div class="detail-section">
      <div class="detail-label">科目</div>
      <div class="detail-value">
        ${escapeHtml(subjectName)}
        ${isMastered ? '<span class="mastered-badge">✓ 已掌握</span>' : '<span class="unmastered-badge">○ 未掌握</span>'}
      </div>
    </div>
    
    <div class="detail-section">
      <div class="detail-label">录入时间</div>
      <div class="detail-value">${date}</div>
    </div>
    
    <div class="detail-section">
      <div class="detail-label">复习情况</div>
      <div class="detail-value">
        总复习: ${reviewCount}次 | 正确: ${correctCount}次
        ${reviewCount > 0 ? ` | 正确率: ${Math.round((correctCount / reviewCount) * 100)}%` : ''}
      </div>
    </div>
  `;

  if (error.question) {
    html += `
      <div class="detail-section">
        <div class="detail-label">题目内容</div>
        <div class="detail-value">${escapeHtml(error.question)}</div>
      </div>
    `;
  }

  if (error.image_path) {
    html += `
      <div class="detail-section">
        <div class="detail-label">题目图片</div>
        <img class="detail-image" src="${error.image_path}" alt="题目图片">
      </div>
    `;
  }

  if (error.correct_answer) {
    html += `
      <div class="detail-section">
        <div class="detail-label">正确答案</div>
        <div class="detail-value" style="background: rgba(39, 174, 96, 0.08);">${escapeHtml(error.correct_answer)}</div>
      </div>
    `;
  }

  if (error.wrong_reason) {
    html += `
      <div class="detail-section">
        <div class="detail-label">错误原因</div>
        <div class="detail-value" style="background: rgba(231, 76, 60, 0.05);">${escapeHtml(error.wrong_reason)}</div>
      </div>
    `;
  }

  elements.detailContent.innerHTML = html;
  state.currentError = error;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now - date;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;

  return date.toLocaleDateString('zh-CN', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

function truncateText(text, maxLength) {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function resetErrorForm() {
  state.editingErrorId = null;
  state.selectedFile = null;
  state.removeImage = false;
  elements.errorModalTitle.textContent = '添加错题';
  elements.errorForm.reset();
  elements.uploadPreview.style.display = 'block';
  elements.existingImage.style.display = 'none';
  elements.removeImage.checked = false;
  const removeBtn = document.querySelector('.btn-remove-image');
  if (removeBtn) removeBtn.classList.remove('checked');
}

async function fillErrorForm(errorId) {
  try {
    const error = await fetchAPI(`/errors/${errorId}`);
    state.editingErrorId = errorId;
    elements.errorModalTitle.textContent = '编辑错题';
    elements.errorId.value = error.id;
    elements.errorSubject.value = error.subject_id;
    elements.errorQuestion.value = error.question || '';
    elements.errorCorrectAnswer.value = error.correct_answer || '';
    elements.errorWrongReason.value = error.wrong_reason || '';

    if (error.image_path) {
      elements.uploadPreview.style.display = 'none';
      elements.existingImage.style.display = 'block';
      elements.currentImage.src = error.image_path;
    } else {
      elements.uploadPreview.style.display = 'block';
      elements.existingImage.style.display = 'none';
    }

    openModal('modal-error');
  } catch (error) {
    console.error('加载错题详情失败:', error);
    showToast('加载失败', 'error');
  }
}

async function addSubject() {
  const name = elements.newSubjectName.value.trim();
  if (!name) {
    showToast('请输入科目名称', 'error');
    return;
  }

  try {
    const similar = await checkSimilarSubjects(name);
    
    if (similar.length > 0) {
      const result = await showSimilarSubjectsModal(similar, name);
      
      if (result.subject) {
        elements.newSubjectName.value = '';
        showToast(`已选择科目: ${result.subject.name}`);
        return;
      }
      
      if (!result.useNew) {
        return;
      }
    }
    
    await fetchAPI('/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, force: true })
    });
    elements.newSubjectName.value = '';
    await loadSubjects();
    showToast('科目添加成功');
  } catch (error) {
    console.error('添加科目失败:', error);
    showToast(error.message || '添加失败', 'error');
  }
}

async function deleteSubject(id) {
  if (!confirm('确定要删除这个科目吗？')) return;

  try {
    await fetchAPI(`/subjects/${id}`, {
      method: 'DELETE'
    });
    await loadSubjects();
    
    if (state.currentSubjectFilter == id) {
      state.currentSubjectFilter = '';
      renderSubjectFilter();
      await loadErrors(true);
    }
    
    showToast('科目删除成功');
  } catch (error) {
    console.error('删除科目失败:', error);
    showToast(error.message || '删除失败', 'error');
  }
}

async function saveError(formData) {
  const method = state.editingErrorId ? 'PUT' : 'POST';
  const url = state.editingErrorId ? `/errors/${state.editingErrorId}` : '/errors';

  try {
    const result = await fetchAPI(url, {
      method,
      body: formData
    });

    closeModal('modal-error');
    resetErrorForm();
    await loadErrors(true);
    showToast(state.editingErrorId ? '修改成功' : '添加成功');
  } catch (error) {
    console.error('保存错题失败:', error);
    showToast(error.message || '保存失败', 'error');
  }
}

async function deleteError(id) {
  if (!confirm('确定要删除这个错题吗？')) return;

  try {
    await fetchAPI(`/errors/${id}`, {
      method: 'DELETE'
    });
    closeModal('modal-detail');
    await loadErrors(true);
    showToast('删除成功');
  } catch (error) {
    console.error('删除错题失败:', error);
    showToast('删除失败', 'error');
  }
}

async function resetReview(id) {
  if (!confirm('确定要重置这道题的复习记录吗？')) return;

  try {
    await fetchAPI(`/review/reset/${id}`, {
      method: 'POST'
    });
    closeModal('modal-detail');
    await loadErrors(true);
    showToast('复习记录已重置');
  } catch (error) {
    console.error('重置复习记录失败:', error);
    showToast('重置失败', 'error');
  }
}

async function startReview(subjectId = '') {
  try {
    const params = new URLSearchParams({ count: 50 });
    if (subjectId) {
      params.append('subject_id', subjectId);
    }
    
    const result = await fetchAPI(`/review/next?${params}`);
    
    state.reviewQuestions = result.data || [];
    state.currentReviewIndex = 0;
    
    elements.reviewTotal.textContent = result.total;
    
    if (state.reviewQuestions.length === 0) {
      elements.reviewContent.innerHTML = `
        <div class="review-empty">
          <div class="empty-icon">🎉</div>
          <p>太棒了！所有错题都已掌握</p>
        </div>
      `;
      return;
    }
    
    showCurrentReviewQuestion();
    
  } catch (error) {
    console.error('获取复习题失败:', error);
    showToast('获取复习题失败', 'error');
  }
}

function showCurrentReviewQuestion() {
  if (state.currentReviewIndex >= state.reviewQuestions.length) {
    elements.reviewContent.innerHTML = `
      <div class="review-empty">
        <div class="empty-icon">🎉</div>
        <p>本轮复习完成！</p>
        <p style="margin-top: 16px; font-size: 14px; color: var(--text-secondary);">
          点击上方下拉框选择科目继续复习
        </p>
      </div>
    `;
    return;
  }
  
  const question = state.reviewQuestions[state.currentReviewIndex];
  
  elements.reviewCurrent.textContent = state.currentReviewIndex + 1;
  elements.reviewSubjectName.textContent = question.subject_name || '未分类';
  elements.reviewProgressText.textContent = `第 ${state.currentReviewIndex + 1} 题`;
  
  let questionHtml = '';
  if (question.question) {
    questionHtml += `<div>${escapeHtml(question.question)}</div>`;
  }
  if (question.image_path) {
    questionHtml += `<img src="${question.image_path}" alt="题目图片" style="max-width: 100%; border-radius: var(--radius-sm); margin-top: 12px;">`;
  }
  
  if (!questionHtml) {
    questionHtml = '(无题目内容)';
  }
  
  elements.reviewQuestionContent.innerHTML = questionHtml;
  elements.reviewAnswerContent.innerHTML = question.correct_answer || '(无答案)';
  
  elements.reviewQuestionArea.style.display = 'flex';
  elements.reviewAnswerArea.style.display = 'none';
}

async function submitReview(isCorrect) {
  if (state.currentReviewIndex >= state.reviewQuestions.length) {
    return;
  }
  
  const question = state.reviewQuestions[state.currentReviewIndex];
  
  try {
    const result = await fetchAPI('/review/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        error_id: question.id,
        is_correct: isCorrect
      })
    });
    
    if (isCorrect) {
      if (result.mastered) {
        showToast('🎉 太棒了！连续答对，已掌握！', 'success');
      } else {
        showToast('✅ 答对了！继续加油', 'success');
      }
    } else {
      showToast('💪 答错了，继续努力！', 'error');
    }
    
    state.currentReviewIndex++;
    showCurrentReviewQuestion();
    
  } catch (error) {
    console.error('提交复习结果失败:', error);
    showToast('提交失败', 'error');
  }
}

async function loadStats() {
  try {
    const stats = await fetchAPI('/stats');
    
    const summary = stats.summary || {};
    const subjects = stats.subjects || [];
    const history = stats.history || [];
    
    document.getElementById('stat-total').textContent = summary.total_errors || 0;
    document.getElementById('stat-mastered').textContent = summary.mastered_count || 0;
    document.getElementById('stat-unmastered').textContent = summary.unmastered_count || 0;
    document.getElementById('stat-mastery-rate').textContent = (summary.mastery_rate || 0) + '%';
    document.getElementById('stat-accuracy').textContent = (summary.overall_accuracy || 0) + '%';
    document.getElementById('stat-total-reviews').textContent = summary.total_reviews || 0;
    document.getElementById('stat-correct-reviews').textContent = summary.total_correct || 0;
    
    const progressFill = document.getElementById('progress-fill');
    progressFill.style.width = (summary.mastery_rate || 0) + '%';
    
    const subjectList = document.getElementById('stats-subject-list');
    if (subjects.length === 0) {
      subjectList.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">暂无科目数据</p>';
    } else {
      subjectList.innerHTML = subjects.map(s => `
        <div class="subject-stat-item">
          <div class="subject-stat-name">${escapeHtml(s.subject_name)}</div>
          <div class="subject-stat-info">
            <span>总数: ${s.total}</span>
            <span class="mastered">已掌握: ${s.mastered}</span>
            <span class="unmastered">未掌握: ${s.unmastered}</span>
          </div>
        </div>
      `).join('');
    }
    
    renderHistoryChart(history);
    
  } catch (error) {
    console.error('加载统计失败:', error);
    showToast('加载统计失败', 'error');
  }
}

function renderHistoryChart(history) {
  const chartContainer = document.getElementById('stats-history-chart');
  
  if (!history || history.length === 0) {
    chartContainer.innerHTML = '<p style="color: var(--text-secondary); text-align: center;">暂无复习记录</p>';
    return;
  }
  
  const maxReviews = Math.max(...history.map(h => h.reviews || 0), 1);
  
  chartContainer.innerHTML = history.map(h => {
    const height = maxReviews > 0 ? (h.reviews / maxReviews) * 100 : 0;
    const date = new Date(h.date);
    const dayLabel = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
    
    return `
      <div class="history-bar">
        <div class="history-bar-column ${h.reviews === 0 ? 'empty' : ''}" style="height: ${Math.max(height, 5)}%;"></div>
        <div class="history-bar-label">${dayLabel}</div>
      </div>
    `;
  }).join('');
}

function exportPDF() {
  const subjectId = elements.exportSubject.value;
  const mastered = elements.exportMastered.value;
  
  let url = `${API_BASE}/api/export/pdf`;
  const params = new URLSearchParams();
  
  if (subjectId) {
    params.append('subject_id', subjectId);
  }
  if (mastered) {
    params.append('mastered', mastered);
  }
  
  if (params.toString()) {
    url += '?' + params.toString();
  }
  
  window.location.href = url;
  showToast('正在生成PDF，请稍候...');
}

function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

function initEventListeners() {
  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('btn-close') || e.target.dataset.modal) {
      const modalId = e.target.dataset.modal;
      if (modalId) {
        closeModal(modalId);
      }
    }

    if (e.target.classList.contains('modal')) {
      closeModal(e.target.id);
    }
  });

  elements.btnSubjects.addEventListener('click', () => {
    openModal('modal-subjects');
  });

  elements.btnAdd.addEventListener('click', () => {
    resetErrorForm();
    renderErrorSubjectSelect();
    openModal('modal-error');
  });

  elements.btnStats.addEventListener('click', async () => {
    openModal('modal-stats');
    await loadStats();
  });

  elements.btnReview.addEventListener('click', () => {
    openModal('modal-review');
    renderReviewSubjectSelect();
    startReview('');
  });

  elements.reviewSubjectSelect.addEventListener('change', () => {
    startReview(elements.reviewSubjectSelect.value);
  });

  elements.btnShowAnswer.addEventListener('click', () => {
    elements.reviewQuestionArea.style.display = 'none';
    elements.reviewAnswerArea.style.display = 'flex';
  });

  elements.btnWrong.addEventListener('click', () => {
    submitReview(false);
  });

  elements.btnCorrect.addEventListener('click', () => {
    submitReview(true);
  });

  elements.btnExport.addEventListener('click', () => {
    renderExportSubjectSelect();
    openModal('modal-export');
  });

  elements.btnDoExport.addEventListener('click', exportPDF);

  elements.btnAddSubject.addEventListener('click', addSubject);
  elements.newSubjectName.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addSubject();
  });

  elements.subjectList.addEventListener('click', (e) => {
    if (e.target.classList.contains('subject-delete')) {
      const id = e.target.dataset.id;
      deleteSubject(id);
    }
  });

  elements.searchInput.addEventListener('input', debounce((e) => {
    const value = e.target.value.trim();
    state.currentKeyword = value;
    elements.btnClearSearch.style.display = value ? 'block' : 'none';
    loadErrors(true);
  }, 300));

  elements.btnClearSearch.addEventListener('click', () => {
    elements.searchInput.value = '';
    state.currentKeyword = '';
    elements.btnClearSearch.style.display = 'none';
    loadErrors(true);
  });

  elements.subjectFilter.addEventListener('change', (e) => {
    state.currentSubjectFilter = e.target.value;
    loadErrors(true);
  });

  elements.masteredFilter.addEventListener('change', (e) => {
    state.currentMasteredFilter = e.target.value;
    loadErrors(true);
  });

  elements.btnLoadMore.addEventListener('click', () => {
    if (state.hasMore) {
      state.currentPage++;
      loadErrors();
    }
  });

  elements.errorList.addEventListener('click', (e) => {
    const card = e.target.closest('.error-card');
    if (card) {
      const id = card.dataset.id;
      const error = state.errors.find(e => e.id == id);
      if (error) {
        renderDetail(error);
        openModal('modal-detail');
      }
    }
  });

  elements.btnEdit.addEventListener('click', () => {
    if (state.currentError) {
      closeModal('modal-detail');
      fillErrorForm(state.currentError.id);
    }
  });

  elements.btnDelete.addEventListener('click', () => {
    if (state.currentError) {
      deleteError(state.currentError.id);
    }
  });

  elements.btnResetReview.addEventListener('click', () => {
    if (state.currentError) {
      resetReview(state.currentError.id);
    }
  });

  elements.errorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const formData = new FormData();
    formData.append('subject_id', elements.errorSubject.value);
    formData.append('question', elements.errorQuestion.value.trim());
    formData.append('correct_answer', elements.errorCorrectAnswer.value.trim());
    formData.append('wrong_reason', elements.errorWrongReason.value.trim());

    if (state.editingErrorId) {
      formData.append('remove_image', state.removeImage);
    }

    if (state.selectedFile) {
      try {
        showToast('正在压缩图片...');
        const compressedFile = await compressImage(state.selectedFile);
        formData.append('image', compressedFile);
      } catch (error) {
        console.error('图片压缩失败:', error);
        formData.append('image', state.selectedFile);
      }
    }

    saveError(formData);
  });

  elements.errorImage.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
      state.selectedFile = file;
      const reader = new FileReader();
      reader.onload = (event) => {
        elements.uploadPreview.style.display = 'none';
        elements.existingImage.style.display = 'block';
        elements.currentImage.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  });

  elements.changeImage.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) {
      state.selectedFile = file;
      const reader = new FileReader();
      reader.onload = (event) => {
        elements.currentImage.src = event.target.result;
      };
      reader.readAsDataURL(file);
    }
  });

  elements.removeImage.addEventListener('change', (e) => {
    state.removeImage = e.target.checked;
    const btn = document.querySelector('.btn-remove-image');
    if (state.removeImage) {
      btn.classList.add('checked');
    } else {
      btn.classList.remove('checked');
    }
  });

  document.querySelector('.btn-remove-image').addEventListener('click', (e) => {
    if (e.target.tagName !== 'INPUT') {
      e.preventDefault();
      elements.removeImage.checked = !elements.removeImage.checked;
      elements.removeImage.dispatchEvent(new Event('change'));
    }
  });

  window.addEventListener('beforeunload', () => {
    saveScrollPosition();
  });

  window.addEventListener('scroll', debounce(() => {
    if (document.querySelector('.modal.active')) {
      return;
    }
    saveScrollPosition();
  }, 200));
}

async function init() {
  const savedScroll = localStorage.getItem(STORAGE_KEY_SCROLL);
  if (savedScroll) {
    try {
      const data = JSON.parse(savedScroll);
      const now = Date.now();
      if (now - data.timestamp < 5 * 60 * 1000) {
        state.currentSubjectFilter = data.subjectFilter || '';
        state.currentMasteredFilter = data.masteredFilter || '';
        state.currentKeyword = data.keyword || '';
        state.currentPage = data.page || 1;
        
        if (state.currentKeyword) {
          elements.searchInput.value = state.currentKeyword;
          elements.btnClearSearch.style.display = 'block';
        }
        
        if (state.currentMasteredFilter) {
          elements.masteredFilter.value = state.currentMasteredFilter;
        }
      }
    } catch (e) {
      console.error('恢复状态失败:', e);
    }
  }

  initEventListeners();
  await loadSubjects();
  await loadErrors(false);
}

init();
