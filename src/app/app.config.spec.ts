import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { FirebaseApp } from '@angular/fire/app';
import { Auth } from '@angular/fire/auth';
import { Firestore } from '@angular/fire/firestore';
import { getAuth } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import { environment } from './environments/environment';
import { appConfig } from './app.config';
import { routes } from './app.routes';

describe('appConfig', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
  });

  it('starts Firebase with the environment config', () => {
    const app = TestBed.inject(FirebaseApp);

    expect(app.options.projectId).toBe(environment.firebaseConfig.projectId);
    expect(app.options.apiKey).toBe(environment.firebaseConfig.apiKey);
  });

  it('provides a Firestore the services can use', () => {
    // The services take Firestore from @angular/fire but call the functions
    // in firebase/firestore. If the two ever load different copies of the
    // SDK, these calls throw.
    const firestore = TestBed.inject(Firestore);

    expect(firestore.app.name).toBe(TestBed.inject(FirebaseApp).name);
    expect(collection(firestore, 'posts').path).toBe('posts');
    expect(doc(firestore, 'posts', 'first').path).toBe('posts/first');
  });

  it('provides the same Auth that AuthService signs in with', () => {
    // AuthService and the admin route guard must share one Auth, or a
    // sign-in would not count for the guard.
    expect(TestBed.inject(Auth)).toBe(getAuth());
  });

  it('registers the app routes', () => {
    expect(TestBed.inject(Router).config.map((r) => r.path)).toEqual(
      routes.map((r) => r.path),
    );
  });
});
