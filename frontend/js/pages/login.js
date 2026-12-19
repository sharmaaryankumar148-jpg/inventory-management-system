import { api, session } from '../api.js';
import { $, handleSubmit, showFormError } from '../ui.js';

const openDashboard = () => window.location.replace('/dashboard');
if (session.token) openDashboard();
$('#expired').hidden = !new URLSearchParams(window.location.search).has('expired');

const form = $('#auth-form');
let registering = false;

// Ek hi form login aur register dono ka kaam karta hai, sirf text badalta hai.
$('#switch').addEventListener('click', () => {
  registering = !registering;
  $('#title').textContent = registering ? 'Create your account' : 'Log in';
  $('[type=submit]', form).textContent = registering ? 'Create account' : 'Log in';
  $('#switch-text').textContent = registering ? 'Already have an account?' : 'New here?';
  $('#switch').textContent = registering ? 'Log in' : 'Create an account';
  $('#username-hint').hidden = !registering;
  $('#password-hint').hidden = !registering;
  form.password.autocomplete = registering ? 'new-password' : 'current-password';
  $('#expired').hidden = true;
  showFormError(form, null);
});

handleSubmit(form, async ({ username, password }) => {
  session.save(await api.post(`/auth/${registering ? 'register' : 'login'}`, { username, password }));
  openDashboard();
});
