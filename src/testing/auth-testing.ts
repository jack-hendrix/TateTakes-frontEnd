/**
 * A fake Firebase Auth backend for tests, so sign-in runs through the real
 * SDK without reaching Google. The SDK looks up `fetch` on each request, so
 * spying on it intercepts every Auth REST call.
 */

export const TEST_USER = {
  uid: 'tate-uid',
  email: 'tate@example.com',
  password: 'correct-horse',
};

function base64Url(value: object): string {
  return btoa(JSON.stringify(value))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/** An unsigned ID token; the client SDK only decodes it, never verifies it. */
export function fakeIdToken(projectId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url({ alg: 'none', typ: 'JWT' });
  const payload = base64Url({
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: TEST_USER.uid,
    user_id: TEST_USER.uid,
    email: TEST_USER.email,
    email_verified: true,
    iat: now,
    exp: now + 3600,
    auth_time: now,
    firebase: { sign_in_provider: 'password' },
  });
  return `${header}.${payload}.signature`;
}

function json(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export interface AuthBackend {
  fetch: jasmine.Spy;
  idToken: string;
  /** Emails that the sign-in endpoint was called with. */
  signInEmails: () => string[];
}

/**
 * Answers sign-in with TEST_USER's password and rejects any other password
 * the way Firebase does. Other requests pass through to the real fetch.
 */
export function stubAuthBackend(projectId: string): AuthBackend {
  const realFetch = window.fetch.bind(window);
  const idToken = fakeIdToken(projectId);
  const signInEmails: string[] = [];

  const spy = spyOn(window, 'fetch').and.callFake(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = JSON.parse(String(init?.body ?? '{}'));

      if (url.includes('accounts:signInWithPassword')) {
        signInEmails.push(body.email);
        if (
          body.email !== TEST_USER.email ||
          body.password !== TEST_USER.password
        ) {
          return json(
            { error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } },
            400,
          );
        }
        return json({
          kind: 'identitytoolkit#VerifyPasswordResponse',
          localId: TEST_USER.uid,
          email: TEST_USER.email,
          idToken,
          refreshToken: 'fake-refresh-token',
          expiresIn: '3600',
          registered: true,
        });
      }

      if (url.includes('accounts:lookup')) {
        return json({
          users: [
            {
              localId: TEST_USER.uid,
              email: TEST_USER.email,
              emailVerified: true,
              providerUserInfo: [
                {
                  providerId: 'password',
                  email: TEST_USER.email,
                  federatedId: TEST_USER.email,
                  rawId: TEST_USER.email,
                },
              ],
              createdAt: '1700000000000',
              lastLoginAt: '1700000000000',
            },
          ],
        });
      }

      return realFetch(input, init);
    },
  );

  return { fetch: spy, idToken, signInEmails: () => [...signInEmails] };
}
