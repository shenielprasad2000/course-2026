import { describe, expect, it } from 'vitest';
import { AppError, Unauthenticated, ValidationFailed } from '../../src/domain';
import { createTestApp, makeSession } from '../helpers/fakes';

describe('sign in / out / restore', () => {
  it('validates input locally, then stores and publishes the session', async () => {
    const app = createTestApp(null);
    await expect(app.useCases.signIn.execute({ email: ' ', password: '' })).rejects.toBeInstanceOf(ValidationFailed);
    expect(app.auth.loginCalls).toHaveLength(0);

    const session = await app.useCases.signIn.execute({ email: ' admin@axs.local ', password: 'secret123' });
    expect(app.auth.loginCalls[0]).toEqual({ email: 'admin@axs.local', password: 'secret123' });
    expect(app.useCases.session.current()).toEqual(session);
    expect(await app.storage.load()).toEqual(session);
  });

  it('keeps the user signed out when the server rejects the login', async () => {
    const app = createTestApp(null);
    app.auth.failLoginWith = new Unauthenticated('Invalid email or password');
    await expect(app.useCases.signIn.execute({ email: 'a@b.co', password: 'x' })).rejects.toThrow('Invalid email or password');
    expect(app.useCases.session.current()).toBeNull();
    expect(await app.storage.load()).toBeNull();
  });

  it('notifies subscribers and signs out cleanly', async () => {
    const app = createTestApp('admin');
    let calls = 0;
    const unsubscribe = app.useCases.session.subscribe(() => calls++);
    await app.storage.save(makeSession('admin'));
    await app.useCases.signOut.execute();
    expect(calls).toBe(1);
    expect(app.useCases.session.current()).toBeNull();
    expect(await app.storage.load()).toBeNull();
    unsubscribe();
  });

  it('restores a valid stored session and refreshes the role from the server', async () => {
    const app = createTestApp(null);
    app.auth.role = 'supervisor';
    await app.storage.save(makeSession('driver'));
    expect((await app.useCases.restoreSession.execute())?.role).toBe('supervisor');
    expect(app.useCases.session.current()?.role).toBe('supervisor');
  });

  it('drops an expired or rejected session, but survives a network failure', async () => {
    const expired = createTestApp(null);
    await expired.storage.save(makeSession('admin', { expiresAt: '2000-01-01T00:00:00.000Z' }));
    expect(await expired.useCases.restoreSession.execute()).toBeNull();
    expect(await expired.storage.load()).toBeNull();

    const rejected = createTestApp(null);
    await rejected.storage.save(makeSession('admin'));
    rejected.auth.currentUserError = new Unauthenticated();
    expect(await rejected.useCases.restoreSession.execute()).toBeNull();
    expect(rejected.useCases.session.current()).toBeNull();

    const offline = createTestApp(null);
    await offline.storage.save(makeSession('admin'));
    offline.auth.currentUserError = new AppError('NETWORK_ERROR', 'offline');
    expect((await offline.useCases.restoreSession.execute())?.token).toBe('token-1');
    expect(offline.useCases.session.current()).not.toBeNull();
  });

  it('restores nothing when no session was stored', async () => {
    expect(await createTestApp(null).useCases.restoreSession.execute()).toBeNull();
  });
});
