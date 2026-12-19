'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const sidebar = require('../../js/profileSidebar');

function createMemStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('profileSidebar helpers format labels and canonical work links cleanly', () => {
  assert.equal(sidebar.formatFormLabel('ghazal'), 'Ghazal');
  assert.equal(sidebar.formatFormLabel('nazm'), 'Nazm');
  assert.equal(sidebar.formatFormLabel('shayari'), 'Shayari');
  assert.equal(
    sidebar.buildWorkHref({ share_path: '/mirza-ghalib/ghazal/dil-e-naadaan', id: 'w-1' }),
    '/mirza-ghalib/ghazal/dil-e-naadaan'
  );
  assert.equal(
    sidebar.buildWorkHref({ id: 'w-99' }),
    'diwan.html?post=w-99'
  );
  assert.equal(
    sidebar.buildMyPoetPageHref({ username: 'sriomdash04_0113', pen_name: 'sriom.dash04' }),
    'diwan.html?writer=sriomdash04_0113'
  );
  assert.equal(
    sidebar.buildMyPoetPageHref({ pen_name: 'Mirza Ghalib' }),
    'diwan.html?writer=Mirza%20Ghalib'
  );
  assert.equal(
    sidebar.buildMyPoetPageHref(null),
    'diwan.html'
  );
});

test('createSidebarApiClient checks username, updates identity + token, uploads avatar, and manages saved works', async () => {
  const storage = createMemStorage();
  storage.setItem('lafzon:auth:jwt:v1', 'old.jwt.token');
  storage.setItem('lafzon:auth:session:v1', JSON.stringify({
    user: { id: 'u1', email: 'a@b.com' },
    profile: { id: 'u1', username: 'old_name', pen_name: 'Old Name' }
  }));

  const calls = [];
  const client = sidebar.createSidebarApiClient({
    storage,
    fetchFn: async (url, init) => {
      calls.push({ url, method: init.method, auth: init.headers.Authorization });
      if (url.startsWith('/api/profile/check-username')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, data: { username: 'new_name', available: true } }) };
      }
      if (url === '/api/profile/identity') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            data: {
              token: 'fresh.jwt.token',
              profile: { id: 'u1', username: 'new_name', pen_name: 'New Name', bio: 'Updated' }
            }
          })
        };
      }
      if (url === '/api/profile/avatar') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            data: {
              avatar_url: 'data:image/png;base64,abc',
              profile: { id: 'u1', username: 'new_name', pen_name: 'New Name', avatar_url: 'data:image/png;base64,abc' }
            }
          })
        };
      }
      if (url.startsWith('/api/profile/works')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, data: { items: [{ id: 'w1' }] } }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, data: { items: [{ id: 's1' }], saved: false } }) };
    }
  });

  const check = await client.checkUsername('new_name');
  assert.equal(check.available, true);

  await client.updateIdentity({ username: 'new_name', pen_name: 'New Name', bio: 'Updated' });
  assert.equal(storage.getItem('lafzon:auth:jwt:v1'), 'fresh.jwt.token');

  const av = await client.uploadAvatar('data:image/png;base64,abc');
  assert.equal(av.avatar_url, 'data:image/png;base64,abc');

  const pub = await client.getPublishedWorks();
  assert.equal(pub.items.length, 1);

  const saved = await client.getSavedWorks();
  assert.equal(saved.items.length, 1);

  await client.removeSavedWork('s1');
  assert.equal(calls[calls.length - 1].method, 'DELETE');
  assert.equal(calls[calls.length - 1].auth, 'Bearer fresh.jwt.token');
});
