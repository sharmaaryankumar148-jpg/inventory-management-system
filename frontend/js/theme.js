// Light/dark theme. Ye file <head> me sabse pehle chalti hai, taaki page khulte waqt galat colour na chamke.
// User ne khud chuna ho to wahi, warna computer ki setting.
document.documentElement.dataset.theme = localStorage.getItem('inventory.theme')
  ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
