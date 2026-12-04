    const $ = id => document.getElementById(id);
    const authKey = 'eduverse-demo-authenticated';
    const roleKey = 'eduverse-demo-role';
    const rolePermissionsKey = 'eduverse-demo-role-permissions';
    const managedUsersKey = 'eduverse-managed-users';
    const admissionsPipelineKey = 'eduverse-admissions-pipeline';
    const identitySequenceKey = 'eduverse-id-card-sequences';
    const adminStorageKey = 'eduverse-demo-super-admin';
    const adminEmail = 'superadmin@eduverse.local';
    const roleHomePaths = {
      super_admin: 'dashboard.html',
      student: 'dashboard.html',
      parent_guardian: 'dashboard.html',
      faculty: 'dashboard.html',
      staff: 'dashboard.html',
      management: 'dashboard.html',
      business_partner: 'dashboard.html',
      guest: 'dashboard.html'
    };
    let mode = 'login';
    let hasNewAdminCredentials = false;
    let activeSuperAdmin = null;
    if (sessionStorage.getItem(authKey) === 'true' || localStorage.getItem(authKey) === 'true') {
      const role = sessionStorage.getItem(roleKey) || localStorage.getItem(roleKey) || 'super_admin';
      let roleEnabled = true;
      const savedPermissions = localStorage.getItem(rolePermissionsKey);
      if (savedPermissions && role !== 'super_admin') {
        try {
          roleEnabled = JSON.parse(savedPermissions)?.[role]?.enabled !== false;
        } catch (error) {
          console.error('Saved role permissions are invalid; requiring a new sign-in.', error);
          roleEnabled = false;
        }
      }
      if (roleHomePaths[role] && roleEnabled) {
        window.location.replace(roleHomePaths[role]);
      } else {
        sessionStorage.removeItem(authKey);
        localStorage.removeItem(authKey);
        sessionStorage.removeItem(roleKey);
        localStorage.removeItem(roleKey);
      }
    }
    function randomHex(byteLength) {
      const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
      return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    }
    function generateTemporaryPassword() {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
      const bytes = crypto.getRandomValues(new Uint8Array(20));
      return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
    }
    async function hashPassword(password, salt) {
      if (!crypto.subtle) throw new Error('Secure browser crypto is unavailable. Open this page using VS Code Live Server.');
      const encoded = new TextEncoder().encode(salt + password);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    }
    async function generateAndSaveAdminCredentials() {
      const password = generateTemporaryPassword();
      const account = { email: adminEmail, salt: randomHex(16) };
      account.passwordHash = await hashPassword(password, account.salt);
      localStorage.setItem(adminStorageKey, JSON.stringify(account));
      activeSuperAdmin = account;
      $('generatedAdminEmail').textContent = account.email;
      $('generatedAdminPassword').textContent = password;
      hasNewAdminCredentials = true;
      $('adminSetupNotice').hidden = mode === 'signup';
      return account;
    }
    async function initializeSuperAdmin() {
      const saved = localStorage.getItem(adminStorageKey);
      if (saved) {
        const account = JSON.parse(saved);
        if (account.email !== adminEmail || !account.salt || !account.passwordHash) {
          throw new Error("Saved Super Admin demo data is invalid. Clear this browser's site data to regenerate it.");
        }
        return account;
      }
      return generateAndSaveAdminCredentials();
    }
    const superAdminSetup = initializeSuperAdmin()
      .then(account => { activeSuperAdmin = account; return account; })
      .catch(error => {
        $('notice').textContent = `Could not set up the demo Super Admin: ${error.message}`;
        $('submitBtn').disabled = true;
        return null;
      });
    function setMode(next) {
      mode = next;
      const signup = mode === 'signup';
      const resetting = mode === 'reset';
      const login = !signup && !resetting;
      $('adminSetupNotice').hidden = signup || resetting || !hasNewAdminCredentials;
      $('accessTabs').classList.toggle('hidden', resetting);
      $('loginTab').classList.toggle('active', login);
      $('signupTab').classList.toggle('active', signup);
      $('loginTab').setAttribute('aria-selected', String(login));
      $('signupTab').setAttribute('aria-selected', String(signup));
      $('heading').textContent = signup ? 'Create your account' : resetting ? 'Choose a new password' : 'Login';
      $('subtitle').textContent = signup
        ? 'Join the EduVerse learning experience.'
        : resetting
          ? 'Create a new password for your EduVerse account.'
          : 'Sign in to continue to your EduVerse.';
      $('nameField').classList.toggle('hidden', !signup);
      $('roleField').classList.toggle('hidden', !signup);
      $('subroleField').classList.toggle('hidden', !signup);
      $('confirmField').classList.toggle('hidden', !signup && !resetting);
      $('confirmLabel').textContent = resetting ? 'CONFIRM NEW PASSWORD' : 'CONFIRM PASSWORD';
      if (signup) {
        $('subroleField').classList.add('hidden');
        $('roleHint').classList.add('hidden');
        $('subrole').replaceChildren(new Option('Select your main role first', ''));
        $('subrole').disabled = true;
        $('role').value = '';
      }
      $('loginOptions').classList.toggle('hidden', signup || resetting);
      $('submitBtn').textContent = signup ? 'CREATE ACCOUNT' : resetting ? 'UPDATE PASSWORD' : 'SIGN IN';
      $('password').autocomplete = signup || resetting ? 'new-password' : 'current-password';
      $('notice').textContent = '';
    }
    $('loginTab').addEventListener('click', () => setMode('login'));
    $('signupTab').addEventListener('click', () => setMode('signup'));
    if (window.eduVerseSupabase) {
      window.eduVerseSupabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          if (session?.user?.email) $('email').value = session.user.email;
          setMode('reset');
        }
      });
    }
    $('togglePass').addEventListener('click', () => { const p = $('password'); p.type = p.type === 'password' ? 'text' : 'password'; $('togglePass').textContent = p.type === 'password' ? 'SHOW' : 'HIDE'; });
    const roleOptions = {
      student: ['Regular Student', 'Online Student', 'Research Student', 'Internee'],
      parent_guardian: ['Parent', 'Guardian'],
      faculty: ['Teacher', 'Instructor', 'Lecturer', 'Professor', 'Trainer'],
      staff: ['Developer', 'Accountant', 'Librarian', 'Marketing Officer', 'Research Officer', 'Certification Officer', 'Events Coordinator', 'Driver', 'Security Officer', 'Device Controller', 'Support Staff'],
      management: ['Director', 'Department Head', 'Academic Coordinator', 'Institution Administrator'],
      business_partner: ['Company Representative', 'Vendor', 'Supplier'],
      guest: ['Visitor', 'Guest Speaker', 'External Examiner']
    };
    const approvalRequired = {
      faculty: 'Faculty accounts require institutional verification or an invitation.',
      staff: 'Staff accounts require institutional verification or an invitation.',
      management: 'Management designations require administrator approval.',
      business_partner: 'Business Partner accounts require business verification.'
    };
    function updateRoleFields() {
      const role = $('role').value;
      const subrole = $('subrole');
      // Clear the previous role's designations before adding the selected role's list.
      subrole.replaceChildren();
      const choices = roleOptions[role] || [];
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = choices.length ? 'Select your designation' : 'Select a main role first';
      placeholder.disabled = true;
      placeholder.selected = true;
      subrole.appendChild(placeholder);
      choices.forEach(label => {
        const option = document.createElement('option');
        option.value = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        option.textContent = label;
        subrole.appendChild(option);
      });
      subrole.disabled = choices.length === 0;
      $('subroleField').classList.toggle('hidden', choices.length === 0);
      $('roleHint').textContent = approvalRequired[role] ||
        (role === 'guest' ? 'Guest accounts receive limited access.' :
          role === 'student' ? 'Student access is subject to registration verification.' :
            role === 'parent_guardian' ? 'Parent / Guardian access is subject to verification of the student relationship.' : '');
      $('roleHint').classList.toggle('hidden', !role);
    }
    $('role').addEventListener('change', updateRoleFields);
    $('subrole').addEventListener('change', () => {
      if ($('role').value === 'student' && $('subrole').value === 'internee') {
        $('roleHint').textContent = 'Internship applicants can create an account and access internship application updates.';
      }
    });
    $('forgot').addEventListener('click', async e => {
      e.preventDefault();
      $('notice').textContent = '';
      const recoveryEmail = $('email').value.trim();
      if (window.eduVerseSupabase && recoveryEmail.toLowerCase() !== adminEmail) {
        if (!recoveryEmail || !$('email').checkValidity()) {
          $('notice').textContent = 'Enter your account email address first.';
          $('email').focus();
          return;
        }
        try {
          const { error } = await window.eduVerseSupabase.auth.resetPasswordForEmail(recoveryEmail, {
            redirectTo: `${window.location.origin}/`
          });
          if (error) throw error;
          $('notice').textContent = 'If that account exists, password reset instructions have been sent to its email address.';
        } catch (error) {
          $('notice').textContent = `Could not send password reset instructions: ${error.message}`;
        }
        return;
      }
      try {
        if (!(activeSuperAdmin || await superAdminSetup)) return;
        await generateAndSaveAdminCredentials();
        $('email').value = adminEmail;
        $('password').value = '';
        $('notice').textContent = 'A new temporary Super Admin password was generated. Save it from the box above.';
      } catch (error) {
        $('notice').textContent = `Could not generate a new demo password: ${error.message}`;
      }
    });
    $('accessForm').addEventListener('submit', async e => {
      e.preventDefault(); $('notice').textContent = '';
      const email = $('email').value.trim(), password = $('password').value;
      if (!email || !$('email').checkValidity()) { $('notice').textContent = 'Please enter a valid email address.'; $('email').focus(); return; }
      if (password.length < 6) { $('notice').textContent = 'Password must be at least 6 characters.'; $('password').focus(); return; }
      if (mode === 'reset') {
        if (password !== $('confirm').value) {
          $('notice').textContent = 'Passwords do not match.';
          $('confirm').focus();
          return;
        }
        const { error } = await window.eduVerseSupabase.auth.updateUser({ password });
        if (error) {
          $('notice').textContent = `Could not update your password: ${error.message}`;
          return;
        }
        const { error: signOutError } = await window.eduVerseSupabase.auth.signOut();
        if (signOutError) {
          $('notice').textContent = `Password updated, but sign-out failed: ${signOutError.message}`;
          return;
        }
        $('password').value = '';
        $('confirm').value = '';
        setMode('login');
        $('notice').textContent = 'Password updated. Sign in with your new password.';
        return;
      }
      if (mode === 'signup') {
        if (!$('fullname').value.trim()) { $('notice').textContent = 'Please enter your full name.'; $('fullname').focus(); return; }
        if (password !== $('confirm').value) { $('notice').textContent = 'Passwords do not match.'; $('confirm').focus(); return; }
        const role = $('role').value;
        if (!role) { $('notice').textContent = 'Please select your main role.'; $('role').focus(); return; }
        if (!$('subrole').value) { $('notice').textContent = 'Please select a designation for your main role.'; $('subrole').focus(); return; }
        const roleLabel = $('role').selectedOptions[0].textContent;
        const subroleLabel = $('subrole').selectedOptions[0]?.textContent || '';
        const users = JSON.parse(localStorage.getItem(managedUsersKey) || '[]');
        if (!Array.isArray(users)) {
          $('notice').textContent = 'The local account directory is invalid. Ask an administrator to review it.';
          return;
        }
        if (users.some(user => user.email?.toLowerCase() === email.toLowerCase())) {
          $('notice').textContent = 'An account request already exists for this email. Contact an administrator for its status.';
          return;
        }
        const salt = randomHex(16);
        const passwordHash = await hashPassword(password, salt);
        const userId = crypto.randomUUID ? crypto.randomUUID() : `user-${Date.now()}-${randomHex(8)}`;
        users.unshift({
          id: userId,
          fullName: $('fullname').value.trim(),
          email: email.toLowerCase(),
          role,
          designation: subroleLabel,
          department: '',
          status: 'pending',
          salt,
          passwordHash,
          createdAt: new Date().toISOString()
        });
        let applications = null;
        if (role === 'student') {
          applications = JSON.parse(localStorage.getItem(admissionsPipelineKey) || '[]');
          if (!Array.isArray(applications) || applications.some(application =>
            !application || typeof application.trackingId !== 'string' || typeof application.email !== 'string'
          )) {
            $('notice').textContent = 'The admissions tracking data is invalid. Ask an administrator to review it.';
            return;
          }
          if (applications.some(application =>
            application.email.toLowerCase() === email.toLowerCase() && application.status !== 'rejected'
          )) {
            $('notice').textContent = 'An admissions inquiry already exists for this email. Contact an administrator for its status.';
            return;
          }
          const year = new Date().getFullYear();
          const sequence = applications.reduce((highest, application) => {
            const match = String(application.trackingId || '').match(new RegExp(`^APP-${year}-(\\\\d+)$`));
            return match ? Math.max(highest, Number(match[1])) : highest;
          }, 0) + 1;
          const now = new Date().toISOString();
          applications.unshift({
            id: `admission-${userId}`,
            trackingId: `APP-${year}-${String(sequence).padStart(4, '0')}`,
            userId,
            fullName: $('fullname').value.trim(),
            email: email.toLowerCase(),
            phone: '',
            course: '',
            careerPath: '',
            stage: 'inquiry',
            status: 'pending_approval',
            examResult: '',
            certificateId: '',
            notes: '',
            createdAt: now,
            updatedAt: now,
            history: [{ stage: 'inquiry', status: 'pending_approval', at: now }]
          });
        }
        localStorage.setItem(managedUsersKey, JSON.stringify(users));
        if (applications) localStorage.setItem(admissionsPipelineKey, JSON.stringify(applications));
          if (window.eduVerseSupabase) {
            const { data, error } = await window.eduVerseSupabase.auth.signUp({
              email,
              password,
              options: {
                data: {
                  full_name: $('fullname').value.trim(),
                  role,
                  designation: subroleLabel
                }
              }
            });
            if (error) {
              $('notice').textContent = `Could not create the Supabase account: ${error.message}`;
              return;
            }
            if (data.user) {
              if (role === 'student') {
                const year = new Date().getFullYear();
                const trackingId = `APP-${year}-${String(Date.now()).slice(-6)}`;
                await window.eduVerseSupabase.from('admissions').insert({
                  tracking_id: trackingId,
                  user_id: data.user.id,
                  full_name: $('fullname').value.trim(),
                  email: email.toLowerCase()
                });
              }
            }
          }
        setMode('login');
        $('email').value = email;
        $('password').value = '';
        $('notice').textContent = 'Your account request was submitted for administrator approval. Sign-in and a role-based ID card will be enabled after approval.';
      } else {
        if (window.eduVerseSupabase) {
          const { data, error } = await window.eduVerseSupabase.auth.signInWithPassword({ email, password });
          if (!error && data.user) {
            const { data: profile, error: profileError } = await window.eduVerseSupabase
              .from('profiles')
              .select('role,status')
              .eq('id', data.user.id)
              .single();
            if (!profileError && profile?.status === 'active') {
              const role = profile.role;
              const userId = data.user.id;
              if ($('remember').checked) {
                localStorage.setItem(authKey, 'true');
                localStorage.setItem(roleKey, role);
                localStorage.setItem('eduverse-demo-user-id', userId);
                localStorage.setItem('eduverse-demo-user-email', email.toLowerCase());
              } else {
                sessionStorage.setItem(authKey, 'true');
                sessionStorage.setItem(roleKey, role);
                sessionStorage.setItem('eduverse-demo-user-id', userId);
                sessionStorage.setItem('eduverse-demo-user-email', email.toLowerCase());
              }
              window.location.replace(roleHomePaths[role] || roleHomePaths.student);
              return;
            }
            if (!profileError && profile?.status === 'pending') {
              await window.eduVerseSupabase.auth.signOut();
              $('notice').textContent = 'Your account is still awaiting administrator approval.';
              return;
            }
          }
        }
        const account = activeSuperAdmin || await superAdminSetup;
        if (!account) return;
        const passwordHash = await hashPassword(password, account.salt);
        let role = 'super_admin';
        let userId = '';
        let accountEmail = account.email;
        if (email.toLowerCase() !== account.email || passwordHash !== account.passwordHash) {
          const users = JSON.parse(localStorage.getItem(managedUsersKey) || '[]');
          if (!Array.isArray(users)) {
            $('notice').textContent = 'The local account directory is invalid. Ask an administrator to review it.';
            return;
          }
          const user = users.find(item => item.email?.toLowerCase() === email.toLowerCase());
          if (!user || !user.salt || !user.passwordHash || await hashPassword(password, user.salt) !== user.passwordHash) {
            $('notice').textContent = 'Incorrect email or password.';
            $('password').focus();
            return;
          }
          if (user.status === 'pending') {
            $('notice').textContent = 'Your account is still awaiting administrator approval.';
            return;
          }
          if (user.status !== 'active') {
            $('notice').textContent = 'This account is not active. Contact an administrator.';
            return;
          }
          const savedPermissions = localStorage.getItem(rolePermissionsKey);
          if (savedPermissions && JSON.parse(savedPermissions)?.[user.role]?.enabled === false) {
            $('notice').textContent = 'This role portal is currently disabled. Contact an administrator.';
            return;
          }
          role = user.role;
          userId = user.id;
          accountEmail = user.email;
        }
        if ($('remember').checked) {
          localStorage.setItem(authKey, 'true');
          localStorage.setItem(roleKey, role);
          localStorage.setItem('eduverse-demo-user-id', userId);
          localStorage.setItem('eduverse-demo-user-email', accountEmail);
          sessionStorage.removeItem(authKey);
          sessionStorage.removeItem(roleKey);
          sessionStorage.removeItem('eduverse-demo-user-id');
          sessionStorage.removeItem('eduverse-demo-user-email');
        } else {
          sessionStorage.setItem(authKey, 'true');
          sessionStorage.setItem(roleKey, role);
          sessionStorage.setItem('eduverse-demo-user-id', userId);
          sessionStorage.setItem('eduverse-demo-user-email', accountEmail);
          localStorage.removeItem(authKey);
          localStorage.removeItem(roleKey);
          localStorage.removeItem('eduverse-demo-user-id');
          localStorage.removeItem('eduverse-demo-user-email');
        }
        window.location.replace(roleHomePaths[role]);
      }
    });
 