'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { ConflictError, ValidationError, NotFoundError, UnauthorizedError } = require('../../lib/errors');
const { createProfileStudioService } = require('../../lib/profileStudioService');
const { createAvatarStorage } = require('../../lib/avatarStorage');

test('checkUsernameAvailability distinguishes available, current user, taken, and invalid handles', async () => {
  const service = createProfileStudioService({
    repository: {
      findProfileByUsername: async (u) => (u === 'mirza_ghalib' ? { id: 'u-ghalib', username: u } : null)
    }
  });

  const avail = await service.checkUsernameAvailability('new_poet', 'u-me');
  assert.equal(avail.available, true);
  assert.equal(avail.username, 'new_poet');

  const own = await service.checkUsernameAvailability('mirza_ghalib', 'u-ghalib');
  assert.equal(own.available, true);
  assert.equal(own.isCurrent, true);

  const taken = await service.checkUsernameAvailability('mirza_ghalib', 'u-me');
  assert.equal(taken.available, false);

  const reserved = await service.checkUsernameAvailability('admin', 'u-me');
  assert.equal(reserved.available, false);
});

test('updateIdentity enforces uniqueness (409 Conflict) and re-signs JWT on success', async () => {
  let updatedPayload = null;
  const service = createProfileStudioService({
    repository: {
      findProfileByUsername: async (u) => (u === 'taken_name' ? { id: 'other-user', username: u } : null),
      updateProfileFields: async (userId, fields) => {
        updatedPayload = { userId, fields };
        return {
          conflict: false,
          data: {
            id: userId,
            username: fields.username || 'old_name',
            pen_name: fields.pen_name || 'Old Name',
            bio: fields.bio || '',
            avatar_url: null
          }
        };
      }
    },
    signToken: (claims) => ({ token: `signed.${claims.username}.jwt`, expiresIn: 3600, expiresAt: 9999999999 })
  });

  await assert.rejects(
    () => service.updateIdentity('u-1', { username: 'taken_name' }),
    ConflictError
  );
  await assert.rejects(
    () => service.updateIdentity('u-1', {}),
    ValidationError
  );
  await assert.rejects(
    () => service.updateIdentity('', { pen_name: 'Test' }),
    UnauthorizedError
  );

  const ok = await service.updateIdentity(
    'u-1',
    { username: 'free_poet', pen_name: 'Free Poet', bio: 'Writing softly.' },
    { email: 'free@lafzon.in', provider: 'google' }
  );
  assert.equal(updatedPayload.userId, 'u-1');
  assert.equal(ok.profile.username, 'free_poet');
  assert.equal(ok.token, 'signed.free_poet.jwt');
});

test('uploadAvatar validates magic bytes, stores via injected adapter, and updates profile', async () => {
  const pngBuf = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from([0x00, 0x00, 0x00, 0x0d])
  ]);
  const validPngUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;

  const storage = createAvatarStorage({
    getAdminClient: () => ({
      storage: {
        from: () => ({
          upload: async () => ({ error: { message: 'bucket missing' } }),
          getPublicUrl: () => ({ data: {} })
        })
      }
    })
  });

  const service = createProfileStudioService({
    avatarStorage: storage,
    repository: {
      updateProfileFields: async (_id, fields) => ({
        conflict: false,
        data: { id: 'u-1', username: 'poet_1', avatar_url: fields.avatar_url }
      })
    }
  });

  const res = await service.uploadAvatar('u-1', validPngUrl);
  assert.equal(res.storage, 'inline_data_url');
  assert.ok(res.avatar_url.startsWith('data:image/png;base64,'));
  assert.equal(res.profile.avatar_url, res.avatar_url);

  const missingUserService = createProfileStudioService({
    avatarStorage: storage,
    repository: { updateProfileFields: async () => ({ conflict: false, data: null }) }
  });
  await assert.rejects(() => missingUserService.uploadAvatar('u-1', validPngUrl), NotFoundError);
});

test('getPublishedWorks and getSavedWorks attach canonical share URLs', async () => {
  const sampleWork = {
    id: 'w-1',
    author_username: 'mirza_ghalib',
    author_name: 'Mirza Ghalib',
    form_code: 'ghazal',
    title: 'Dil-e-Naadaan',
    body: 'Dil-e-naadaan tujhe hua kya hai',
    wah_count: 249
  };

  const service = createProfileStudioService({
    repository: {
      findPublishedWorksByAuthor: async () => ({ items: [sampleWork], total: 1 }),
      findSavedWorksByUser: async () => ({ items: [sampleWork], total: 1, source: 'work_wahs' }),
      saveWorkForUser: async () => ({ saved: true, source: 'work_wahs' }),
      unsaveWorkForUser: async () => ({ saved: false, source: 'work_wahs' })
    }
  });

  const pub = await service.getPublishedWorks('u-1');
  assert.equal(pub.items.length, 1);
  assert.equal(pub.items[0].share_url, 'https://lafzon.in/mirza-ghalib/ghazal/dil-e-naadaan');

  const saved = await service.getSavedWorks('u-1');
  assert.equal(saved.source, 'work_wahs');
  assert.equal(saved.items[0].share_path, '/mirza-ghalib/ghazal/dil-e-naadaan');

  assert.deepEqual(await service.saveWork('u-1', 'w-1'), { saved: true, source: 'work_wahs' });
  assert.deepEqual(await service.removeSavedWork('u-1', 'w-1'), { saved: false, source: 'work_wahs' });
});

test('publishWork and deletePublishedWork validate input, persist works, and attach share links', async () => {
  const validId = '550e8400-e29b-41d4-a716-446655440000';
  let createdInput = null;
  const service = createProfileStudioService({
    repository: {
      createPublishedWork: async (authorId, fields) => {
        createdInput = { authorId, fields };
        return {
          id: validId,
          author_id: authorId,
          author_username: 'sriomdash04_0113',
          author_name: 'sriom.dash04',
          form_code: fields.form_code,
          script_code: fields.script_code,
          title: fields.title,
          body: fields.body,
          wah_count: 0
        };
      },
      deletePublishedWork: async (authorId, workId) => authorId === 'u-1' && workId === validId
    }
  });

  await assert.rejects(() => service.publishWork('', { form_code: 'shayari', body: 'hi' }), UnauthorizedError);
  await assert.rejects(() => service.publishWork('u-1', { form_code: 'shayari', body: '' }), ValidationError);
  await assert.rejects(() => service.publishWork('u-1', { form_code: 'ghazal', body: 'a\nb\nc\nd' }), ValidationError);
  await assert.rejects(() => service.publishWork('u-1', { form_code: 'nazm', body: 'a\nb\nc\nd' }), ValidationError);

  const pub = await service.publishWork('u-1', {
    form_code: 'shayari',
    title: 'Chandni',
    body: 'Chandni raat mein khamosh sitare'
  });
  assert.equal(createdInput.authorId, 'u-1');
  assert.equal(pub.work.id, validId);
  assert.equal(pub.work.share_path, '/sriomdash04-0113/sher/chandni');

  const untitledShayari = await service.publishWork('u-1', {
    form_code: 'shayari',
    body: 'Bas do lafz kaafi hain'
  });
  assert.equal(untitledShayari.work.title, null);

  await assert.rejects(() => service.deletePublishedWork('', validId), UnauthorizedError);
  await assert.rejects(() => service.deletePublishedWork('u-1', 'not-a-uuid'), ValidationError);
  await assert.rejects(() => service.deletePublishedWork('other-user', validId), NotFoundError);
  assert.deepEqual(await service.deletePublishedWork('u-1', validId), { deleted: true, id: validId });
});
