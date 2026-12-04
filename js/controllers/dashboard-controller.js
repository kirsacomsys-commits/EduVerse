const role = sessionStorage.getItem('eduverse-demo-role')
  || localStorage.getItem('eduverse-demo-role')
  || 'guest';
const email = sessionStorage.getItem('eduverse-demo-user-email')
  || localStorage.getItem('eduverse-demo-user-email')
  || '';

document.getElementById('welcome').textContent = email
  ? `Welcome back, ${email.split('@')[0]}`
  : 'Welcome to EduVerse';
document.getElementById('role').textContent = role.replaceAll('_', ' ');
document.getElementById('accountEmail').textContent = email || 'Not provided';

document.getElementById('logout')?.addEventListener('click', async () => {
  const authKeys = [
    'eduverse-demo-authenticated',
    'eduverse-demo-role',
    'eduverse-demo-user-id',
    'eduverse-demo-user-email'
  ];
  authKeys.forEach(key => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  });
  if (window.eduVerseSupabase) {
    await window.eduVerseSupabase.auth.signOut();
  }
  window.location.replace('/index.html');
});
