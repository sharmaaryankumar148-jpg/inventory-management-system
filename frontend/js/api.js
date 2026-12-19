// Backend se baat karne wali file. Poore frontend me fetch() sirf yahin use hota hai.
const TOKEN_KEY = 'inventory.token';
const USER_KEY = 'inventory.user';

export const session = {
  get token() { return localStorage.getItem(TOKEN_KEY); },
  get username() { return localStorage.getItem(USER_KEY) ?? ''; },
  save({ token, user }) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, user.username);
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

async function send(method, path, body) {
  const { token } = session;
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check that it is running, then try again.');
  }
  if (res.ok) return res;

  // Token expire ho gaya: session saaf karo aur login page par bhejo.
  if (res.status === 401 && token) {
    session.clear();
    window.location.replace('/?expired=1');
  }
  const data = await res.json().catch(() => null);
  const error = new Error(data?.error?.message ?? 'Something went wrong. Please try again.');
  error.fields = data?.error?.fields ?? {};
  throw error;
}

const sendJson = async (...args) => {
  const res = await send(...args);
  return res.status === 204 ? null : res.json();
};

export const api = {
  get: (path) => sendJson('GET', path),
  post: (path, body) => sendJson('POST', path, body),
  put: (path, body) => sendJson('PUT', path, body),
  delete: (path) => sendJson('DELETE', path),
};

/** { search: 'rice', page: 1 } ko "?search=rice&page=1" banata hai. Khaali values chhod deta hai. */
export function toQuery(params) {
  const entries = Object.entries(params).filter(([, value]) => value !== '' && value != null);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

/** Paginated list ke saare pages, 100-100 karke. stop(items) true de to aage ke pages nahi mangwata. */
export async function getAll(path, params = {}, stop = () => false) {
  const all = [];
  for (let page = 1, pages = 1; page <= pages; page += 1) {
    const { items, pagination } = await api.get(`${path}${toQuery({ ...params, page, limit: 100 })}`);
    all.push(...items);
    pages = stop(items) ? 0 : pagination.pages;
  }
  return all;
}

export function saveFile(blob, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Download link me token nahi bhej sakte, isliye file fetch karke browser se save karwate hain. */
export async function download(path, filename) {
  saveFile(await (await send('GET', path)).blob(), filename);
}
