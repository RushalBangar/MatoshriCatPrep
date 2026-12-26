function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Initialize Supabase Client
if (typeof SUPABASE_URL === 'undefined') {
    var SUPABASE_URL = 'https://hcbcsziktqnuvbtpvtxa.supabase.co';
}
if (typeof SUPABASE_ANON_KEY === 'undefined') {
    var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhjYmNzemlrdHFudXZidHB2dHhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMxOTk1NjAsImV4cCI6MjA4ODc3NTU2MH0.wSnD6RAoOxudRdZQe1GPRX7i5iDrPSdofM7QO0m97pU';
}

// Create a single supabase client for interacting with your database
if (typeof supabase === 'undefined' || (supabase && typeof supabase.auth === 'undefined')) {
    var supabase = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
}

let authMode = 'login'; // 'login' or 'signup'
let currentUser = null;
let currentProfile = null;

document.addEventListener('DOMContentLoaded', async () => {
    ensureMobileMenu();

    // Detect standalone login / signup page mode
    const path = window.location.pathname.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    if (path.includes('signup') || params.get('mode') === 'signup') {
        authMode = 'signup';
    }
    if (path.includes('login') || path.includes('signup')) {
        updateAuthUI();
    }

    // Check active session on load
    const { data: { session } } = await supabase.auth.getSession();
    handleSessionState(session);

    if (session && (path.includes('login') || path.includes('signup'))) {
        const { data: prof } = await supabase.from('profiles').select('role').eq('id', session.user.id).single();
        window.location.href = prof && prof.role === 'faculty' ? '/admin' : '/dashboard';
        return;
    }

    // Listen for auth changes
    supabase.auth.onAuthStateChange((event, session) => {
        handleSessionState(session);
    });

    // Modal UX: close on backdrop click, Escape key, and submit on Enter
    const authOverlay = document.getElementById('auth-modal-overlay');
    if (authOverlay) {
        authOverlay.addEventListener('click', (e) => {
            if (e.target === authOverlay) closeAuthModal();
        });
    }

    ['auth-email', 'auth-password', 'auth-fullname'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAuthAction();
                }
            });
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && authOverlay && authOverlay.style.display === 'flex') {
            closeAuthModal();
        }
    });
});

function handleBranchClick(event) {
    if (!currentUser) {
        event.preventDefault();
        openAuthModal('login');
    }
}

function getCurrentPageKey() {
    const path = window.location.pathname.toLowerCase();
    if (path.includes('dashboard')) return 'dashboard';
    if (path.includes('admin')) return 'admin';
    if (path.includes('about')) return 'about';
    if (path.includes('signup')) return 'signup';
    if (path.includes('login')) return 'login';
    if (path.includes('quiz') || path.includes('fds') || path.includes('/os') || path.includes('iot') || path.includes('math')) return 'quiz';
    return 'home';
}

function ensureMobileMenu() {
    const header = document.querySelector('.site-header');
    const nav = document.getElementById('main-nav');
    if (!header || !nav) return;

    // Show a clean, compact brand title on mobile & desktop without ugly 2-line wrap
    const brandEl = header.querySelector('.logo-area b');
    if (brandEl && !brandEl.dataset.normalized) {
        brandEl.dataset.normalized = '1';
        if (window.location.pathname.toLowerCase().includes('admin')) {
            brandEl.textContent = 'Faculty Portal';
        } else {
            brandEl.textContent = 'MatoshriCATPrep';
        }
    }

    if (!header.querySelector('.nav-toggle')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-toggle';
        btn.setAttribute('aria-label', 'Toggle navigation menu');
        btn.setAttribute('aria-expanded', 'false');
        btn.setAttribute('aria-controls', 'main-nav');
        btn.innerHTML = '<span></span><span></span><span></span>';

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = header.classList.toggle('nav-open');
            btn.setAttribute('aria-expanded', String(isOpen));
        });

        header.insertBefore(btn, nav);

        document.addEventListener('click', (e) => {
            if (!header.contains(e.target) && header.classList.contains('nav-open')) {
                header.classList.remove('nav-open');
                btn.setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && header.classList.contains('nav-open')) {
                header.classList.remove('nav-open');
                btn.setAttribute('aria-expanded', 'false');
            }
        });

        window.addEventListener('resize', () => {
            if (window.innerWidth > 768 && header.classList.contains('nav-open')) {
                header.classList.remove('nav-open');
                btn.setAttribute('aria-expanded', 'false');
            }
        });
    }
}

function closeMobileMenu() {
    const header = document.querySelector('.site-header');
    const btn = header ? header.querySelector('.nav-toggle') : null;
    if (header) header.classList.remove('nav-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}

function renderNavbar(session, profile) {
    ensureMobileMenu();
    const nav = document.getElementById('main-nav');
    if (!nav) return;

    const page = getCurrentPageKey();
    const isLoggedIn = Boolean(session);
    const isFaculty = Boolean(profile && profile.role === 'faculty');

    const cls = (key, extra = '') => {
        const classes = [];
        if (page === key) classes.push('active');
        if (extra) classes.push(extra);
        return classes.length ? ` class="${classes.join(' ')}"` : '';
    };

    if (isLoggedIn) {
        let html = `<a href='/'${cls('home')}>Home</a>`;
        if (isFaculty) {
            html += `<a href='/admin'${cls('admin')}>Admin</a>`;
        } else {
            html += `<a href='/dashboard'${cls('dashboard')}>Dashboard</a>`;
        }
        html += `<a href='/about'${cls('about')}>About</a>`;
        html += `<a href='#' class='nav-logout' onclick="event.preventDefault(); closeMobileMenu(); handleLogout()">Logout</a>`;
        nav.innerHTML = html;
    } else {
        const isOnAuthPage = page === 'login' || page === 'signup';
        let html = `<a href='/'${cls('home')}>Home</a>`;
        html += `<a href='/about'${cls('about')}>About</a>`;
        if (isOnAuthPage) {
            html += `<a href='/login'${cls('login')} onclick="if(window.location.pathname.includes('login')){event.preventDefault(); setAuthMode('login');}">Login</a>`;
            html += `<a href='/signup'${cls('signup', 'nav-cta')} onclick="if(window.location.pathname.includes('login')){event.preventDefault(); setAuthMode('signup');}">Sign Up</a>`;
        } else {
            html += `<a href='/login' onclick="event.preventDefault(); closeMobileMenu(); openAuthModal('login')">Login</a>`;
            html += `<a href='/signup' class='nav-cta' onclick="event.preventDefault(); closeMobileMenu(); openAuthModal('signup')">Sign Up</a>`;
        }
        nav.innerHTML = html;
    }

    nav.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', closeMobileMenu);
    });
}

async function handleSessionState(session) {
    const heroLoginBtn = document.getElementById('hero-login-btn');
    const heroPracticeBtn = document.getElementById('hero-practice-btn');

    if (session) {
        currentUser = session.user;
        if (heroLoginBtn) heroLoginBtn.style.display = 'none';
        if (heroPracticeBtn) {
            const isFacultyRole = Boolean(currentProfile && currentProfile.role === 'faculty');
            heroPracticeBtn.textContent = isFacultyRole ? 'Open Admin Portal' : 'Go to Dashboard';
            heroPracticeBtn.setAttribute('href', isFacultyRole ? '/admin' : '/dashboard');
        }

        // Render logged-in nav immediately, then refresh once profile role is loaded
        renderNavbar(session, currentProfile);

        const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', currentUser.id)
            .single();
        currentProfile = profile || null;
        if (heroPracticeBtn) {
            const isFacultyRole = Boolean(currentProfile && currentProfile.role === 'faculty');
            heroPracticeBtn.textContent = isFacultyRole ? 'Open Admin Portal' : 'Go to Dashboard';
            heroPracticeBtn.setAttribute('href', isFacultyRole ? '/admin' : '/dashboard');
        }
        renderNavbar(session, currentProfile);
    } else {
        currentUser = null;
        currentProfile = null;
        if (heroLoginBtn) heroLoginBtn.style.display = 'inline-flex';
        if (heroPracticeBtn) {
            heroPracticeBtn.textContent = 'Start Practicing';
            heroPracticeBtn.setAttribute('href', '#subjects');
        }
        renderNavbar(null, null);
    }
}

// Modal functions
function setAuthMode(mode) {
    authMode = mode;
    updateAuthUI();
}

function openAuthModal(mode) {
    authMode = mode;
    const overlay = document.getElementById('auth-modal-overlay');
    if (!overlay) {
        window.location.href = mode === 'signup' ? '/signup' : '/login';
        return;
    }
    overlay.style.display = 'flex';
    updateAuthUI();
}

function closeAuthModal() {
    document.getElementById('auth-modal-overlay').style.display = 'none';
}

function toggleAuthMode() {
    authMode = authMode === 'login' ? 'signup' : 'login';
    updateAuthUI();
}

function togglePasswordVisibility(btn) {
    const input = document.getElementById('auth-password');
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
    btn.innerHTML = isHidden
        ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
        : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
}

function updateAuthUI() {
    const title = document.getElementById('auth-modal-title');
    const subtitle = document.getElementById('auth-modal-subtitle');
    const actionBtn = document.getElementById('auth-action-btn');
    const toggleText = document.getElementById('auth-toggle-text');
    const toggleLink = document.getElementById('auth-toggle-link');
    const nameInput = document.getElementById('auth-fullname');
    const errorMsg = document.getElementById('auth-error-msg');
    const loginTab = document.getElementById('auth-tab-login');
    const signupTab = document.getElementById('auth-tab-signup');
    if (!title || !actionBtn || !errorMsg) return;
    
    errorMsg.style.display = 'none';

    if (loginTab && signupTab) {
        loginTab.classList.toggle('active', authMode === 'login');
        signupTab.classList.toggle('active', authMode === 'signup');
    }

    if (authMode === 'login') {
        title.textContent = 'Welcome Back';
        if (subtitle) subtitle.textContent = 'Sign in to track your CAT prep progress';
        actionBtn.textContent = 'Log In';
        if (toggleText) toggleText.textContent = "Don't have an account?";
        if (toggleLink) toggleLink.textContent = 'Sign Up';
        if (nameInput) nameInput.style.display = 'none';
        if (window.location.pathname.toLowerCase().includes('login') || window.location.pathname.toLowerCase().includes('signup')) {
            document.title = 'Login - MatoshriCATPrep';
        }
    } else {
        title.textContent = 'Create Account';
        if (subtitle) subtitle.textContent = 'Start tracking your quizzes, XP, and progress';
        actionBtn.textContent = 'Sign Up';
        if (toggleText) toggleText.textContent = 'Already have an account?';
        if (toggleLink) toggleLink.textContent = 'Log In';
        if (nameInput) nameInput.style.display = 'block';
        if (window.location.pathname.toLowerCase().includes('login') || window.location.pathname.toLowerCase().includes('signup')) {
            document.title = 'Sign Up - MatoshriCATPrep';
        }
    }
}

function showAuthError(msg, isSuccess = false) {
    const errorMsg = document.getElementById('auth-error-msg');
    errorMsg.textContent = msg;
    errorMsg.style.color = isSuccess ? '#34d399' : '#fb7185';
    errorMsg.style.background = isSuccess ? 'rgba(16, 185, 129, 0.1)' : 'rgba(244, 63, 94, 0.1)';
    errorMsg.style.borderColor = isSuccess ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)';
    errorMsg.style.display = 'block';
}

async function handleAuthAction() {
    const email = document.getElementById('auth-email').value.trim();
    const password = document.getElementById('auth-password').value;
    const actionBtn = document.getElementById('auth-action-btn');

    if (!email || !password) {
        showAuthError("Please fill in all fields.");
        return;
    }

    actionBtn.textContent = 'Processing...';
    actionBtn.disabled = true;

    try {
        if (authMode === 'login') {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: email,
                password: password
            });
            if (error) throw error;
            if (document.getElementById('auth-modal-overlay')) closeAuthModal();
            const p = window.location.pathname.toLowerCase();
            if (p === '/' || p === '/index.html' || p.includes('login') || p.includes('signup')) {
                const { data: prof } = await supabase.from('profiles').select('role').eq('id', data.user.id).single();
                window.location.href = prof && prof.role === 'faculty' ? '/admin' : '/dashboard';
            }
        } else {
            const fullName = document.getElementById('auth-fullname').value.trim();
            if(!fullName) {
                showAuthError("Please enter your full name.");
                actionBtn.textContent = 'Sign Up';
                actionBtn.disabled = false;
                return;
            }

            const { data, error } = await supabase.auth.signUp({
                email: email,
                password: password,
                options: {
                    data: {
                        full_name: fullName
                    }
                }
            });
            if (error) throw error;
            showAuthError("Success! You can now log in (or check email for confirmation).", true);
            setTimeout(() => toggleAuthMode(), 2000);
        }
    } catch (err) {
        showAuthError(err.message);
    } finally {
        if(authMode === 'login') actionBtn.textContent = 'Log In';
        else actionBtn.textContent = 'Sign Up';
        actionBtn.disabled = false;
    }
}

async function signInWithGoogle() {
    try {
        const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + '/dashboard' // redirect to dashboard on success
            }
        });
        if (error) throw error;
    } catch (err) {
        showAuthError(err.message);
    }
}

async function handleLogout() {
    await supabase.auth.signOut();
    if (window.location.pathname.includes('/dashboard') || window.location.pathname.includes('/admin')) {
        window.location.href = '/';
    } else {
        window.location.reload();
    }
}
