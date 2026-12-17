import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { Auth, getAuth, provideAuth } from '@angular/fire/auth';
import * as firebaseAuth from 'firebase/auth';
import { environment } from './environments/environment';
import { stubAuthBackend, TEST_USER } from '../testing/auth-testing';
import { routes } from './app.routes';

@Component({ template: 'feed page' })
class FeedStubComponent {}

@Component({ template: 'admin page' })
class AdminStubComponent {}

/**
 * The real routes, guards and redirects, with stand-in pages so the test
 * checks routing alone.
 */
function routesWithStubPages(): Routes {
  return routes.map((route) => {
    if (route.path === 'admin') {
      return {
        ...route,
        loadComponent: undefined,
        component: AdminStubComponent,
      };
    }
    if (route.component) {
      return { ...route, component: FeedStubComponent };
    }
    return route;
  });
}

describe('App routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routesWithStubPages()),
        provideFirebaseApp(() => initializeApp(environment.firebaseConfig)),
        provideAuth(() => getAuth()),
      ],
    });
  });

  afterEach(async () => {
    // The default app's Auth outlives each test, so never leave it signed in.
    await firebaseAuth.signOut(firebaseAuth.getAuth());
  });

  it('keeps the admin route behind the auth guard', () => {
    const admin = routes.find((route) => route.path === 'admin');

    expect(admin?.canActivate?.length).toBe(1);
    expect(admin?.data?.['authGuardPipe']).toEqual(jasmine.any(Function));
  });

  it('sends a signed out visitor from /admin to the feed', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/admin');

    expect(TestBed.inject(Router).url).toBe('/feed');
    expect(harness.routeNativeElement?.textContent).toContain('feed page');
  });

  it('lets a signed in user open /admin', async () => {
    stubAuthBackend(environment.firebaseConfig.projectId);
    const harness = await RouterTestingHarness.create();
    await firebaseAuth.signInWithEmailAndPassword(
      TestBed.inject(Auth),
      TEST_USER.email,
      TEST_USER.password,
    );

    await harness.navigateByUrl('/admin', AdminStubComponent);

    expect(TestBed.inject(Router).url).toBe('/admin');
  });

  it('opens the feed for the empty path and unknown paths', async () => {
    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    await harness.navigateByUrl('/');
    expect(router.url).toBe('/feed');

    await harness.navigateByUrl('/no-such-page');
    expect(harness.routeNativeElement?.textContent).toContain('feed page');
  });
});
