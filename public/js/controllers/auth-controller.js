export const authStore = Object.freeze({
  authenticated: 'eduverse-demo-authenticated',
  role: 'eduverse-demo-role',
  userId: 'eduverse-demo-user-id',
  email: 'eduverse-demo-user-email'
});

export function clearAuthStorage() {
  Object.values(authStore).forEach(key => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  });
}
