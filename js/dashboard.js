let loadedProfile = null;
let currentSessionUserId = null;

function switchChartTab(tab) {
    const trendBtn = document.getElementById('tab-trend');
    const masteryBtn = document.getElementById('tab-mastery');
    const trendWrap = document.getElementById('trend-chart-wrap');
    const masteryWrap = document.getElementById('mastery-chart-wrap');
    if (!trendBtn || !masteryBtn || !trendWrap || !masteryWrap) return;

    const showTrend = tab === 'trend';
    trendBtn.classList.toggle('active', showTrend);
    masteryBtn.classList.toggle('active', !showTrend);
    trendWrap.style.display = showTrend ? 'block' : 'none';
    masteryWrap.style.display = showTrend ? 'none' : 'block';
}

document.addEventListener('DOMContentLoaded', async () => {
    const profileOverlay = document.getElementById('profile-modal-overlay');
    if (profileOverlay) {
        profileOverlay.addEventListener('click', (e) => {
            if (e.target === profileOverlay && loadedProfile && loadedProfile.branch && loadedProfile.semester) {
                closeProfileSetupModal();
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && profileOverlay && profileOverlay.style.display === 'flex' && loadedProfile && loadedProfile.branch && loadedProfile.semester) {
            closeProfileSetupModal();
        }
    });

    // Load session immediately without fragile timeout
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
        window.location.href = '/login';
        return;
    }

    const user = session.user;
    currentSessionUserId = user.id;
    const displayName = user.user_metadata.full_name || user.email.split('@')[0] || 'Student';
    document.getElementById('dash-name').textContent = displayName;
    const avatarEl = document.getElementById('dash-avatar');
    if (avatarEl) avatarEl.textContent = displayName.trim().charAt(0).toUpperCase();

    // Fetch Profile
    const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

    if (error) {
        // PGRST116 means 0 rows returned (profile doesn't exist yet)
        if (error.code === 'PGRST116') {
            await supabase.from('profiles').insert({
                id: user.id,
                full_name: displayName,
                email: user.email,
                role: 'student'
            });
            openProfileSetupModal(true);
            return;
        }
        console.error("Error fetching profile:", error);
        return;
    }

    loadedProfile = profile;
    if (profile.role === 'faculty') {
        window.location.href = '/admin';
        return;
    }
    if (profile.full_name) {
        document.getElementById('dash-name').textContent = profile.full_name;
        if (avatarEl) avatarEl.textContent = profile.full_name.trim().charAt(0).toUpperCase();
    }

    if (!profile.branch || !profile.semester) {
        openProfileSetupModal(true);
    } else {
        document.getElementById('dash-info').innerHTML = `
            <span class="dash-chip">${escapeHtml(profile.branch)}</span>
            <span class="dash-chip">Semester ${escapeHtml(profile.semester)}</span>
        `;
        document.getElementById('dash-xp').textContent = `${profile.total_xp || 0} XP`;
        
        loadSubjects(profile.branch, profile.semester);
        loadAnalytics(user.id);
        loadLeaderboard(profile.branch);
    }
});

function openProfileSetupModal(isForced = false) {
    const closeBtn = document.getElementById('close-profile-modal-btn');
    if (closeBtn) {
        closeBtn.style.display = isForced ? 'none' : 'block';
    }
    if (loadedProfile) {
        if (loadedProfile.branch) document.getElementById('profile-branch').value = loadedProfile.branch;
        if (loadedProfile.semester) document.getElementById('profile-sem').value = String(loadedProfile.semester);
    }
    document.getElementById('profile-error').style.display = 'none';
    document.getElementById('profile-modal-overlay').style.display = 'flex';
}

function closeProfileSetupModal() {
    document.getElementById('profile-modal-overlay').style.display = 'none';
}

async function saveProfile() {
    const branch = document.getElementById('profile-branch').value;
    const sem = document.getElementById('profile-sem').value;
    const errorEl = document.getElementById('profile-error');
    const btn = document.getElementById('save-profile-btn');

    if (!branch || !sem) {
        errorEl.textContent = "Please select both Branch and Semester.";
        errorEl.style.display = 'block';
        return;
    }

    errorEl.style.display = 'none';
    btn.textContent = 'Saving...';
    btn.disabled = true;

    try {
        const { data: { user } } = await supabase.auth.getUser();
        
        const { error } = await supabase
            .from('profiles')
            .update({ branch: branch, semester: parseInt(sem) })
            .eq('id', user.id);

        if (error) throw error;

        // Reload page to apply changes
        window.location.reload();
    } catch (err) {
        errorEl.textContent = err.message;
        errorEl.style.display = 'block';
        btn.textContent = 'Save Profile';
        btn.disabled = false;
    }
}

async function loadSubjects(branch, semester) {
    const container = document.getElementById('subjects-container');
    
    // Fetch subjects that match the semester, and either match the branch or are 'All'
    const { data: subjects, error } = await supabase
        .from('subjects')
        .select('*')
        .eq('semester', semester)
        .or(`branch.eq.${branch},branch.eq.All`);

    if (error) {
        container.innerHTML = `<p style="color: #ff4d4d;">Failed to load subjects.</p>`;
        return;
    }

    if (subjects.length === 0) {
        container.innerHTML = `<p class="dash-empty">No subjects available for Semester ${semester} ${branch} yet.</p>`;
        return;
    }

    const countEl = document.getElementById('subjects-count');
    if (countEl) countEl.textContent = `${subjects.length} subject${subjects.length === 1 ? '' : 's'} available`;

    let html = '';
    const icons = ['📊', '💻', '⚙️', '📐', '🔬', '🔋', '🌍', '📚'];
    
    subjects.forEach((sub, i) => {
        const icon = icons[i % icons.length];
        html += `
            <a class="dash-subject-card" href="/quiz.html?subject=${encodeURIComponent(sub.name)}">
                <div class="dash-subject-icon">${icon}</div>
                <div class="dash-subject-info">
                    <div class="dash-subject-name">${escapeHtml(sub.display_name)}</div>
                    <div class="dash-subject-meta">${escapeHtml(sub.name.toUpperCase())} • Start quiz</div>
                </div>
                <span class="dash-subject-arrow">→</span>
            </a>
        `;
    });

    container.innerHTML = html;
}

// --- Analytics & Gamification ---

async function loadAnalytics(userId) {
    const { data: attempts, error } = await supabase
        .from('attempts')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

    if (error || !attempts || attempts.length === 0) {
        document.getElementById('charts-container').style.display = 'none';
        document.getElementById('chart-empty-state').style.display = 'block';
        document.getElementById('activity-feed').innerHTML = '<p class="dash-empty">No activity yet. Start a subject quiz above!</p>';
        renderBadges([]);
        return;
    }

    // Update KPI stats
    const passedQuizzes = attempts.filter(a => (a.score / a.total_questions) >= 0.4).length;
    const totalScore = attempts.reduce((sum, a) => sum + (a.score || 0), 0);
    const totalQuestions = attempts.reduce((sum, a) => sum + (a.total_questions || 0), 0);
    const avgAccuracy = totalQuestions > 0 ? Math.round((totalScore / totalQuestions) * 100) : 0;

    document.getElementById('dash-passed').textContent = passedQuizzes;
    const attemptsEl = document.getElementById('dash-attempts');
    const accuracyEl = document.getElementById('dash-accuracy');
    if (attemptsEl) attemptsEl.textContent = attempts.length;
    if (accuracyEl) accuracyEl.textContent = `${avgAccuracy}%`;

    // Draw Score Trend Line Chart (destroy previous instance if re-rendered)
    const trendCanvas = document.getElementById('progressChart');
    const existingTrend = Chart.getChart(trendCanvas);
    if (existingTrend) existingTrend.destroy();
    const ctx = trendCanvas.getContext('2d');
    const labels = attempts.map((a, i) => `#${i + 1} ${a.subject.toUpperCase()}`);
    const scores = attempts.map(a => Math.round((a.score / a.total_questions) * 100));

    new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Score (%)',
                data: scores,
                borderColor: '#38bdf8',
                backgroundColor: 'rgba(56, 189, 248, 0.16)',
                borderWidth: 2.5,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: '#38bdf8',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                fill: true,
                tension: 0.38
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: 'rgba(255,255,255,0.08)' },
                    ticks: { color: 'rgba(255,255,255,0.58)', font: { family: 'Outfit' } }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: 'rgba(255,255,255,0.58)', maxRotation: 35, minRotation: 0, font: { family: 'Outfit' } }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });

    renderRadarChart(attempts);
    renderRecentActivity(attempts);
    renderBadges(attempts);
}

function renderRadarChart(attempts) {
    const subjectMastery = {};
    attempts.forEach(a => {
        if (!subjectMastery[a.subject]) {
            subjectMastery[a.subject] = { totalScore: 0, totalQuestions: 0 };
        }
        subjectMastery[a.subject].totalScore += a.score;
        subjectMastery[a.subject].totalQuestions += a.total_questions;
    });

    const labels = Object.keys(subjectMastery).map(s => s.toUpperCase());
    const data = Object.values(subjectMastery).map(m => (m.totalScore / m.totalQuestions) * 100);

    // If less than 3 subjects, the radar chart looks weird (just a line or point). 
    // Fill with empty placeholders to make a triangle/pentagon
    while(labels.length < 3) {
        labels.push('???');
        data.push(0);
    }

    const radarCanvas = document.getElementById('radarChart');
    const existingRadar = Chart.getChart(radarCanvas);
    if (existingRadar) existingRadar.destroy();
    const ctx = radarCanvas.getContext('2d');
    new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Accuracy (%)',
                data: data,
                backgroundColor: 'rgba(6, 182, 212, 0.2)',
                borderColor: '#06b6d4',
                pointBackgroundColor: '#f43f5e',
                pointBorderColor: '#fff',
                pointHoverBackgroundColor: '#fff',
                pointHoverBorderColor: '#f43f5e',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    angleLines: { color: 'rgba(255,255,255,0.1)' },
                    grid: { color: 'rgba(255,255,255,0.1)' },
                    pointLabels: { color: 'rgba(255,255,255,0.8)', font: { size: 12, family: 'Outfit' } },
                    ticks: { display: false, min: 0, max: 100 }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

function renderRecentActivity(attempts) {
    const feed = document.getElementById('activity-feed');
    const recent = [...attempts].reverse().slice(0, 5);
    
    let html = '';
    recent.forEach(a => {
        const date = new Date(a.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const percentage = (a.score / a.total_questions) * 100;
        const passClass = percentage >= 40 ? 'pass' : 'fail';
        const mins = Math.floor(a.time_taken_seconds / 60);
        const secs = a.time_taken_seconds % 60;
        
        html += `
            <div class="dash-activity-row">
                <div>
                    <div class="dash-activity-title">${escapeHtml(a.subject.toUpperCase())} Quiz</div>
                    <div class="dash-activity-meta">⏱ ${mins}m ${secs}s · ${escapeHtml(date)}</div>
                </div>
                <div class="dash-score-pill ${passClass}">${a.score}/${a.total_questions} (${percentage.toFixed(0)}%)</div>
            </div>
        `;
    });
    
    feed.innerHTML = html;
}

function renderBadges(attempts) {
    const container = document.getElementById('badges-container');
    
    const badges = [
        { id: 'first_step', title: 'First Step', description: 'Complete your first quiz.', icon: '🏆', unlocked: false },
        { id: 'on_a_roll', title: 'On a Roll', description: 'Complete 3 or more quizzes.', icon: '🔥', unlocked: false },
        { id: 'perfectionist', title: 'Perfectionist', description: 'Score 100% on a quiz.', icon: '💯', unlocked: false },
        { id: 'speed_demon', title: 'Speed Demon', description: 'Finish under 5 min with a pass.', icon: '⚡', unlocked: false }
    ];

    if (attempts && attempts.length >= 1) badges[0].unlocked = true;
    if (attempts && attempts.length >= 3) badges[1].unlocked = true;
    
    if (attempts) {
        attempts.forEach(a => {
            const percentage = a.score / a.total_questions;
            if (percentage === 1) badges[2].unlocked = true;
            if (a.time_taken_seconds < 300 && percentage >= 0.4) badges[3].unlocked = true;
        });
    }

    const unlockedCount = badges.filter(b => b.unlocked).length;
    const summaryEl = document.getElementById('badges-summary');
    if (summaryEl) summaryEl.textContent = `${unlockedCount} / ${badges.length} unlocked`;

    let html = '';
    badges.forEach(b => {
        const stateClass = b.unlocked ? 'unlocked' : 'locked';
        html += `
            <div class="dash-badge-card ${stateClass}">
                <div class="dash-badge-icon">${b.icon}</div>
                <div class="dash-badge-title">${b.title}</div>
                <div class="dash-badge-desc">${b.description}</div>
            </div>
        `;
    });

    container.innerHTML = html;
}

async function loadLeaderboard(branch) {
    const container = document.getElementById('leaderboard-container');
    
    // Prefer SECURITY DEFINER RPC (works safely under strict RLS); fallback to profiles query
    let topStudents = null;
    let error = null;

    const rpcRes = await supabase.rpc('get_branch_leaderboard', { p_branch: branch });
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        topStudents = rpcRes.data;
    } else {
        const res = await supabase
            .from('profiles')
            .select('id, full_name, total_xp')
            .eq('branch', branch)
            .eq('role', 'student')
            .order('total_xp', { ascending: false })
            .limit(5);
        topStudents = res.data;
        error = res.error;
    }

    if (error || !topStudents || topStudents.length === 0) {
        container.innerHTML = `<p class="dash-empty">No data yet. Be the first!</p>`;
        return;
    }

    let html = '<ul class="dash-lb-list">';
    topStudents.forEach((student, index) => {
        let rankLabel = `${index + 1}`;
        if (index === 0) rankLabel = '🥇';
        else if (index === 1) rankLabel = '🥈';
        else if (index === 2) rankLabel = '🥉';

        const isMe = currentSessionUserId && student.id === currentSessionUserId;
        const mePill = isMe ? '<span class="dash-you-pill">You</span>' : '';

        html += `
            <li class="dash-lb-row ${isMe ? 'is-me' : ''}">
                <div class="dash-lb-left">
                    <span class="dash-lb-rank">${rankLabel}</span>
                    <span class="dash-lb-name">${escapeHtml(student.full_name || 'Anonymous')}${mePill}</span>
                </div>
                <span class="dash-xp-pill">${student.total_xp || 0} XP</span>
            </li>
        `;
    });
    html += '</ul>';

    container.innerHTML = html;
}

