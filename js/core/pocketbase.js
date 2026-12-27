/* ---------- 1. SELF-CONTAINED POCKETBASE CLIENT ---------- */
const pb = {
  token: '',
  record: null,
  get isValid() {
    return Boolean(this.token && this.record && this.record.id);
  },
  saveAuth(token, record) {
    this.token = token || '';
    this.record = record || null;
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ token: this.token, record: this.record }));
    } catch {}
  },
  loadAuth() {
    try {
      const raw = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
      if (raw && raw.token && raw.record) {
        this.token = raw.token;
        this.record = raw.record;
      }
    } catch {}
  },
  clear() {
    this.token = '';
    this.record = null;
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}
  },
  async request(path, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (this.token) {
      headers['Authorization'] = this.token;
    }
    let res;
    try {
      res = await fetch(`${PB_URL}${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined
      });
    } catch {
      throw new Error("Can't reach the server. Check that it is running and try again.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      let msg = data.message || `Request failed (${res.status})`;
      if (data.data && typeof data.data === 'object') {
        const details = Object.entries(data.data)
          .map(([k, v]) => `${k}: ${v.message || v}`)
          .join(' · ');
        if (details) msg += ` (${details})`;
      }
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return data;
  },
  collection(name) {
    return {
      authWithPassword: async (identity, password) => {
        const authData = await pb.request(`/api/collections/${name}/auth-with-password`, {
          method: 'POST',
          body: { identity, password }
        });
        pb.saveAuth(authData.token, authData.record);
        return authData;
      },
      create: async body => pb.request(`/api/collections/${name}/records`, {
        method: 'POST',
        body
      }),
      update: async (id, body) => pb.request(`/api/collections/${name}/records/${id}`, {
        method: 'PATCH',
        body
      }),
      delete: async id => pb.request(`/api/collections/${name}/records/${id}`, {
        method: 'DELETE'
      }),
      getFullList: async (params = {}) => {
        const items = [];
        for (let page = 1; ; page++) {
          const query = new URLSearchParams({ perPage: '200', page });
          if (params.sort) query.set('sort', params.sort);
          const data = await pb.request(`/api/collections/${name}/records?${query}`);
          items.push(...(data.items || []));
          if (page >= (data.totalPages || 1)) return items;
        }
      }
    };
  }
};

pb.loadAuth();
