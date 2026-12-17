import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { filter } from 'rxjs/operators';
import { initializeApp } from 'firebase/app';
import { Auth, getAuth, signOut, User } from 'firebase/auth';
import { environment } from '../environments/environment';
import {
  AuthBackend,
  stubAuthBackend,
  TEST_USER,
} from '../../testing/auth-testing';
import { AuthService } from './authentication.service';

describe('AuthService', () => {
  let auth: Auth;
  let listeners: ((user: User | null) => void)[];
  let unsubscribes: jasmine.Spy[];

  beforeEach(() => {
    // AuthService calls getAuth() on the default app. Re-initializing with
    // identical options returns the existing app, so it is shared by tests.
    // The same options as appConfig, so its spec can share the app too.
    const app = initializeApp(environment.firebaseConfig);
    auth = getAuth(app);
    listeners = [];
    unsubscribes = [];
    spyOn(auth, 'onAuthStateChanged').and.callFake(((
      cb: (user: User | null) => void,
    ) => {
      listeners.push(cb);
      const unsubscribe = jasmine.createSpy('unsubscribe');
      unsubscribes.push(unsubscribe);
      return unsubscribe;
    }) as never);
  });

  function emit(user: User | null) {
    listeners.forEach((cb) => cb(user));
  }

  it('starts out signed out', () => {
    const service = TestBed.inject(AuthService);
    const states: (User | null)[] = [];
    service.currentAuthStatus.subscribe((s) => states.push(s));

    expect(states).toEqual([null]);
  });

  it('publishes the signed in user and sign out', () => {
    const service = TestBed.inject(AuthService);
    const states: (User | null)[] = [];
    service.currentAuthStatus.subscribe((s) => states.push(s));
    const user = { uid: 'tate' } as User;

    emit(user);
    emit(null);

    expect(states).toEqual([null, user, null]);
  });

  it('does not stack auth listeners when getAuthStatus is called again', () => {
    // HeaderComponent and LoginComponent both call getAuthStatus() on init,
    // so every page view would otherwise add another listener.
    const service = TestBed.inject(AuthService);

    service.getAuthStatus();
    service.getAuthStatus();

    const active = unsubscribes.filter((u) => !u.calls.any()).length;
    expect(active).toBe(1);
  });

  it('has no ID token when signed out', async () => {
    const service = TestBed.inject(AuthService);
    expect(await service.getIdToken()).toBeNull();
  });
});

describe('AuthService sign-in', () => {
  let backend: AuthBackend;
  let service: AuthService;

  beforeEach(() => {
    initializeApp(environment.firebaseConfig);
    backend = stubAuthBackend(environment.firebaseConfig.projectId);
    service = TestBed.inject(AuthService);
  });

  afterEach(async () => {
    // The default app's Auth outlives each test, so never leave it signed in.
    await signOut(getAuth());
  });

  function nextUser(): Promise<User> {
    return firstValueFrom(
      service.currentAuthStatus.pipe(filter((u): u is User => !!u)),
    );
  }

  it('signs in with email and password and publishes the user', async () => {
    const signedIn = nextUser();

    const credential = await service.login(TEST_USER.email, TEST_USER.password);

    expect(credential.user.uid).toBe(TEST_USER.uid);
    expect((await signedIn).email).toBe(TEST_USER.email);
    expect(backend.signInEmails()).toEqual([TEST_USER.email]);
  });

  it("hands out the signed in user's ID token", async () => {
    await service.login(TEST_USER.email, TEST_USER.password);

    expect(await service.getIdToken()).toBe(backend.idToken);
  });

  it('rejects a wrong password and stays signed out', async () => {
    await expectAsync(
      service.login(TEST_USER.email, 'wrong-password'),
    ).toBeRejectedWith(
      jasmine.objectContaining({ code: 'auth/invalid-credential' }),
    );

    expect(await service.getIdToken()).toBeNull();
  });

  it('signs out and publishes it', async () => {
    await service.login(TEST_USER.email, TEST_USER.password);
    await nextUser();
    const signedOut = firstValueFrom(
      service.currentAuthStatus.pipe(filter((u) => u === null)),
    );

    await service.logout();

    expect(await signedOut).toBeNull();
    expect(await service.getIdToken()).toBeNull();
  });
});
