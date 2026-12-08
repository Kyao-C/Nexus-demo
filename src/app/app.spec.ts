import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { MockAuthProvider, MockPlatformRepository, MockTenantDataRepository } from './core/data/mock-repositories';
import { AuthProvider, PlatformRepository, TenantDataRepository } from './core/repositories/repositories';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([]),
        { provide: TenantDataRepository, useClass: MockTenantDataRepository },
        { provide: PlatformRepository, useClass: MockPlatformRepository },
        { provide: AuthProvider, useClass: MockAuthProvider },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });
});
