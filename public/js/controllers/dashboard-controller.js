const role = sessionStorage.getItem('eduverse-demo-role')
  || localStorage.getItem('eduverse-demo-role')
  || 'guest';
const email = sessionStorage.getItem('eduverse-demo-user-email')
  || localStorage.getItem('eduverse-demo-user-email')
  || '';

const welcome = document.getElementById('welcome');
const roleElement = document.getElementById('role');
const emailElement = document.getElementById('accountEmail');
const logoutButton = document.getElementById('logout');

welcome.textContent = email
  ? `Welcome back, ${email.split('@')[0]}`
  : 'Welcome to EduVerse';
roleElement.textContent = role.replaceAll('_', ' ');
emailElement.textContent = email || 'Not provided';

logoutButton?.addEventListener('click', async () => {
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
