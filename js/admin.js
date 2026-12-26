document.addEventListener('DOMContentLoaded', async () => {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
        window.location.href = '/login';
        return;
    }

    const user = session.user;

    // Check if user is faculty
    const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

    if (error || !profile || profile.role !== 'faculty') {
        document.getElementById('access-denied').style.display = 'flex';
        return;
    }

    // Is Faculty
    document.getElementById('faculty-main').style.display = 'block';
    loadStudentInsights();
    loadSubjectsDropdown();
    initBulkDropzone();
});

async function addSubject() {
    const id = document.getElementById('admin-sub-id').value.trim().toLowerCase();
    const name = document.getElementById('admin-sub-name').value.trim();
    const branch = document.getElementById('admin-sub-branch').value;
    const sem = parseInt(document.getElementById('admin-sub-sem').value);
    const msgEl = document.getElementById('admin-msg');

    if (!id || !name) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#ff4d4d';
        msgEl.textContent = 'Please provide both an ID and Display Name.';
        return;
    }

    try {
        const { error } = await supabase
            .from('subjects')
            .insert({
                name: id,
                display_name: name,
                branch: branch,
                semester: sem
            });

        if (error) {
            if (error.code === '23505') throw new Error("Subject ID already exists.");
            throw error;
        }

        msgEl.style.display = 'block';
        msgEl.style.color = '#10b981'; // Green
        msgEl.textContent = 'Successfully added subject: ' + name;
        
        // Reset form and refresh subject dropdown
        document.getElementById('admin-sub-id').value = '';
        document.getElementById('admin-sub-name').value = '';
        loadSubjectsDropdown();

    } catch (err) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#ff4d4d';
        msgEl.textContent = err.message;
    }
}

async function loadStudentInsights() {
    const container = document.getElementById('insights-container');
    const branchFilter = document.getElementById('filter-branch').value;
    
    container.innerHTML = '<p style="color: rgba(255,255,255,0.5);">Loading insights...</p>';

    try {
        let query = supabase
            .from('profiles')
            .select('id, full_name, branch, semester, total_xp')
            .eq('role', 'student')
            .order('total_xp', { ascending: false });
        if (branchFilter !== 'All') {
            query = query.eq('branch', branchFilter);
        }

        const { data: students, error } = await query;
        if (error) throw error;

        if (students.length === 0) {
            container.innerHTML = '<p style="color: rgba(255,255,255,0.5);">No students found.</p>';
            return;
        }

        let html = '';
        students.forEach(s => {
            const isLagging = s.total_xp < 50; // Arbitrary threshold for demo
            
            html += `
                <div style="background: rgba(15,23,42,0.6); padding: 1rem; border-radius: 12px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; border-left: 4px solid ${isLagging ? '#ef4444' : '#10b981'};">
                    <div>
                        <div style="font-weight: 600; color: white;">${escapeHtml(s.full_name || 'Anonymous')}</div>
                        <div style="font-size: 0.85rem; color: var(--text-secondary);">${escapeHtml(s.branch || 'Unset')} | Sem ${escapeHtml(s.semester || '-')}</div>
                    </div>
                    <div style="text-align: right;">
                        <div style="font-size: 1.15rem; font-weight: 700; color: var(--accent-cyan);">${s.total_xp || 0} XP</div>
                        ${isLagging ? '<span style="font-size: 0.72rem; color: #fda4af; background: rgba(244,63,94,0.16); padding: 2px 7px; border-radius: 999px;">Needs Attention</span>' : ''}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    } catch (err) {
        container.innerHTML = `<p style="color: #ff4d4d;">Error loading insights.</p>`;
        console.error(err);
    }
}

async function loadSubjectsDropdown() {
    const dropdown = document.getElementById('admin-q-subject');
    try {
        const { data: subjects, error } = await supabase
            .from('subjects')
            .select('name, display_name');
            
        if (error) throw error;
        
        if (subjects.length === 0) {
            dropdown.innerHTML = '<option value="" disabled selected>No subjects available</option>';
            return;
        }
        
        let html = '<option value="" disabled selected>Select a Subject</option>';
        subjects.forEach(sub => {
            html += `<option value="${escapeHtml(sub.name)}">${escapeHtml(sub.display_name)} (${escapeHtml(sub.name)})</option>`;
        });
        dropdown.innerHTML = html;
    } catch (err) {
        console.error("Failed to load subjects", err);
        dropdown.innerHTML = '<option value="" disabled selected>Error loading subjects</option>';
    }
}

async function submitNewQuestion() {
    const subject = document.getElementById('admin-q-subject').value;
    const text = document.getElementById('admin-q-text').value.trim();
    const optA = document.getElementById('admin-q-optA').value.trim();
    const optB = document.getElementById('admin-q-optB').value.trim();
    const optC = document.getElementById('admin-q-optC').value.trim();
    const optD = document.getElementById('admin-q-optD').value.trim();
    const correctVal = document.getElementById('admin-q-correct').value;
    const msgEl = document.getElementById('admin-q-msg');

    if (!subject || !text || !optA || !optB || !optC || !optD || correctVal === "") {
        msgEl.style.display = 'block';
        msgEl.style.color = '#ff4d4d';
        msgEl.textContent = 'Please fill out all fields and select a correct answer.';
        return;
    }

    try {
        const optionsArray = [optA, optB, optC, optD];
        const correctIndex = parseInt(correctVal);

        const { error } = await supabase
            .from('questions')
            .insert({
                subject: subject,
                question: text,
                options: optionsArray,
                correct_index: correctIndex
            });

        if (error) throw error;

        msgEl.style.display = 'block';
        msgEl.style.color = '#10b981';
        msgEl.textContent = 'Successfully added new question!';
        
        // Clear fields
        document.getElementById('admin-q-text').value = '';
        document.getElementById('admin-q-optA').value = '';
        document.getElementById('admin-q-optB').value = '';
        document.getElementById('admin-q-optC').value = '';
        document.getElementById('admin-q-optD').value = '';
        document.getElementById('admin-q-correct').value = '';

        // Hide success message after 3 seconds
        setTimeout(() => { msgEl.style.display = 'none'; }, 3000);

    } catch (err) {
        msgEl.style.display = 'block';
        msgEl.style.color = '#ff4d4d';
        msgEl.textContent = err.message;
    }
}

// ==============================================================================
// BULK QUESTION IMPORTER (JSON, CSV, or Plain Text)
// ==============================================================================

function switchQuestionMode(mode) {
    const bulkBtn = document.getElementById('tab-q-bulk');
    const singleBtn = document.getElementById('tab-q-single');
    const bulkPanel = document.getElementById('q-mode-bulk');
    const singlePanel = document.getElementById('q-mode-single');
    const templatesRow = document.getElementById('bulk-templates-row');
    const isBulk = mode === 'bulk';
    if (bulkBtn) bulkBtn.classList.toggle('active', isBulk);
    if (singleBtn) singleBtn.classList.toggle('active', !isBulk);
    if (bulkPanel) bulkPanel.style.display = isBulk ? 'block' : 'none';
    if (singlePanel) singlePanel.style.display = isBulk ? 'none' : 'block';
    if (templatesRow) templatesRow.style.display = isBulk ? 'flex' : 'none';
}

function initBulkDropzone() {
    const dropzone = document.getElementById('bulk-dropzone');
    if (!dropzone) return;

    ['dragenter', 'dragover'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            dropzone.classList.add('is-dragover');
        });
    });

    ['dragleave', 'drop'].forEach(evt => {
        dropzone.addEventListener(evt, (e) => {
            e.preventDefault();
            dropzone.classList.remove('is-dragover');
        });
    });

    dropzone.addEventListener('drop', (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        loadBulkFile(file);
    });
}

function loadBulkFile(file) {
    const pill = document.getElementById('bulk-file-pill');
    if (pill) pill.textContent = file.name;
    const reader = new FileReader();
    reader.onload = () => {
        document.getElementById('admin-bulk-text').value = String(reader.result || '');
        previewBulkQuestions();
    };
    reader.readAsText(file);
}

function handleBulkFileSelect(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    loadBulkFile(file);
}

function clearBulkImporter() {
    document.getElementById('admin-bulk-text').value = '';
    document.getElementById('admin-bulk-file').value = '';
    document.getElementById('admin-bulk-preview').style.display = 'none';
    document.getElementById('admin-bulk-msg').style.display = 'none';
    const pill = document.getElementById('bulk-file-pill');
    if (pill) pill.textContent = 'Browse file';
}

function normalizeAnswerIndex(val) {
    if (typeof val === 'number' && val >= 0 && val <= 3) return val;
    const s = String(val ?? '').trim().toUpperCase();
    if (['0', '1', '2', '3'].includes(s)) return parseInt(s, 10);
    if (s === 'A' || s === 'OPTION A') return 0;
    if (s === 'B' || s === 'OPTION B') return 1;
    if (s === 'C' || s === 'OPTION C') return 2;
    if (s === 'D' || s === 'OPTION D') return 3;
    return -1;
}

function parseCsvLine(line) {
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                cur += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === ',' && !inQuotes) {
            cols.push(cur.trim());
            cur = '';
        } else {
            cur += ch;
        }
    }
    cols.push(cur.trim());
    return cols;
}

function parseBulkQuestions(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return { valid: [], errors: ['Please paste questions or choose a file first.'] };

    const valid = [];
    const errors = [];

    // 1. JSON format
    if (text.startsWith('[') || text.startsWith('{')) {
        let parsed;
        try {
            parsed = JSON.parse(text);
        } catch (e) {
            return { valid: [], errors: ['Invalid JSON: ' + e.message] };
        }
        const items = Array.isArray(parsed) ? parsed : [parsed];
        items.forEach((item, idx) => {
            const q = String(item.question || '').trim();
            const opts = Array.isArray(item.options) ? item.options.map(o => typeof o === 'object' ? String(o.text || '').trim() : String(o).trim()) : [];
            const ci = normalizeAnswerIndex(item.correct_index ?? item.correctIndex ?? item.answer ?? item.correct);
            if (!q || opts.length < 2 || ci < 0 || ci >= opts.length) {
                errors.push(`Item ${idx + 1}: missing question, options, or valid correct_index/answer (0-3 or A-D).`);
                return;
            }
            valid.push({ question: q, options: opts, correct_index: ci });
        });
        return { valid, errors };
    }

    // 2. CSV format (detect header or comma-separated 6-column rows)
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const looksLikeCsv = lines.length > 0 && parseCsvLine(lines[0]).length >= 6 && !/^(Q\d*[:.)]|\d+[.)])\s/i.test(lines[0]);
    if (looksLikeCsv) {
        let start = 0;
        const firstCols = parseCsvLine(lines[0]).map(c => c.toLowerCase());
        if (firstCols[0].includes('question')) start = 1;
        for (let i = start; i < lines.length; i++) {
            const cols = parseCsvLine(lines[i]);
            if (cols.length < 6) {
                errors.push(`Line ${i + 1}: expected 6 columns (question,A,B,C,D,correct).`);
                continue;
            }
            const [q, a, b, c, d, ans] = cols;
            const ci = normalizeAnswerIndex(ans);
            if (!q || !a || !b || !c || !d || ci < 0) {
                errors.push(`Line ${i + 1}: invalid question, empty option, or answer "${ans}".`);
                continue;
            }
            valid.push({ question: q, options: [a, b, c, d], correct_index: ci });
        }
        return { valid, errors };
    }

    // 3. Plain text blocks separated by blank lines
    const blocks = text.split(/\n\s*\n+/);
    blocks.forEach((block, idx) => {
        const bLines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        let q = '';
        const opts = [];
        let ans = -1;

        bLines.forEach(line => {
            const ansMatch = line.match(/^(?:answer|ans|correct)\s*[:=\-]\s*([a-d0-3])/i);
            const optMatch = line.match(/^[A-D][).:\-]\s*(.+)$/i);
            if (ansMatch) {
                ans = normalizeAnswerIndex(ansMatch[1]);
            } else if (optMatch) {
                opts.push(optMatch[1].trim());
            } else {
                const cleaned = line.replace(/^(?:Q\d*[:.)]|\d+[.)])\s*/i, '').trim();
                q = q ? `${q} ${cleaned}` : cleaned;
            }
        });

        if (!q || opts.length < 2 || ans < 0 || ans >= opts.length) {
            errors.push(`Block ${idx + 1}: could not parse question, options (A-D), and Answer.`);
            return;
        }
        valid.push({ question: q, options: opts, correct_index: ans });
    });

    return { valid, errors };
}

function showBulkMsg(text, isSuccess = false) {
    const msgEl = document.getElementById('admin-bulk-msg');
    msgEl.style.display = 'block';
    msgEl.className = `bulk-status-banner ${isSuccess ? 'success' : 'error'}`;
    msgEl.textContent = text;
}

function previewBulkQuestions() {
    const raw = document.getElementById('admin-bulk-text').value;
    const previewEl = document.getElementById('admin-bulk-preview');
    const { valid, errors } = parseBulkQuestions(raw);

    if (valid.length === 0) {
        previewEl.style.display = 'none';
        showBulkMsg(errors[0] || 'No valid questions found.', false);
        return;
    }

    const letters = ['A', 'B', 'C', 'D'];
    const summary = errors.length
        ? `Ready: ${valid.length} valid question(s). Skipped ${errors.length} issue(s): ${errors[0]}`
        : `Ready to upload: ${valid.length} valid question(s).`;
    showBulkMsg(summary, errors.length === 0);

    let html = '';
    valid.slice(0, 25).forEach((q, idx) => {
        const optsHtml = q.options.map((o, oi) => {
            const isCorrect = oi === q.correct_index;
            return `<span style="display:inline-block; padding:3px 9px; margin:3px 5px 0 0; border-radius:999px; font-size:0.8rem; background:${isCorrect ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.06)'}; border:1px solid ${isCorrect ? 'rgba(52,211,153,0.45)' : 'rgba(255,255,255,0.1)'}; color:${isCorrect ? '#6ee7b7' : 'var(--text-secondary)'};">${letters[oi] || oi + 1}. ${escapeHtml(o)}</span>`;
        }).join('');

        html += `
            <div style="background: rgba(15,23,42,0.55); border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 0.9rem 1rem; margin-bottom: 0.65rem;">
                <div style="font-weight: 600; font-size: 0.94rem; color: #fff; margin-bottom: 0.35rem;">${idx + 1}. ${escapeHtml(q.question)}</div>
                <div>${optsHtml}</div>
            </div>
        `;
    });
    if (valid.length > 25) {
        html += `<p style="color: var(--text-dim); font-size: 0.85rem; text-align: center;">…and ${valid.length - 25} more question(s) ready to upload.</p>`;
    }

    previewEl.innerHTML = html;
    previewEl.style.display = 'block';
}

async function uploadBulkQuestions() {
    const subject = document.getElementById('admin-q-subject').value;
    if (!subject) {
        showBulkMsg('Please select a Target Subject first.', false);
        return;
    }

    const raw = document.getElementById('admin-bulk-text').value;
    const { valid, errors } = parseBulkQuestions(raw);
    if (valid.length === 0) {
        showBulkMsg(errors[0] || 'No valid questions found to upload.', false);
        return;
    }

    const btn = document.getElementById('bulk-upload-btn');
    btn.disabled = true;
    btn.textContent = 'Uploading...';

    try {
        const rows = valid.map(q => ({
            subject,
            question: q.question,
            options: q.options,
            correct_index: q.correct_index
        }));

        // Upload in batches of 200 for large banks
        const chunkSize = 200;
        for (let i = 0; i < rows.length; i += chunkSize) {
            const chunk = rows.slice(i, i + chunkSize);
            const { error } = await supabase.from('questions').insert(chunk);
            if (error) throw error;
        }

        const extra = errors.length ? ` (${errors.length} invalid item(s) skipped.)` : '';
        showBulkMsg(`Uploaded ${rows.length} question(s) to ${subject.toUpperCase()} successfully!${extra}`, true);
        clearBulkImporter();
        showBulkMsg(`Uploaded ${rows.length} question(s) to ${subject.toUpperCase()} successfully!${extra}`, true);
    } catch (err) {
        showBulkMsg('Upload failed: ' + err.message, false);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Upload All Questions';
    }
}

function downloadSampleTemplate(type) {
    let content = '';
    let filename = '';
    let mime = '';

    if (type === 'json') {
        filename = 'sample_questions.json';
        mime = 'application/json';
        content = JSON.stringify([
            {
                question: 'What is a stack?',
                options: ['FIFO', 'LIFO', 'Tree', 'Graph'],
                correct_index: 1
            },
            {
                question: 'Time complexity of binary search?',
                options: ['O(n)', 'O(n^2)', 'O(log n)', 'O(1)'],
                correct_index: 2
            }
        ], null, 2);
    } else {
        filename = 'sample_questions.csv';
        mime = 'text/csv';
        content = [
            'question,optionA,optionB,optionC,optionD,correct',
            '"What is a stack?","FIFO","LIFO","Tree","Graph","B"',
            '"Time complexity of binary search?","O(n)","O(n^2)","O(log n)","O(1)","C"'
        ].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}
