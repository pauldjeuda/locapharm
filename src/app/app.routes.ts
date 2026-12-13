import { inject } from '@angular/core';
import { type CanActivateFn, type Routes, Router } from '@angular/router';
import { SettingsService } from './core/system/settings.service';

const onboardingDone: CanActivateFn = () => {
  const done = inject(SettingsService).all().onboardingDone;
  return done ? true : inject(Router).parseUrl('/onboarding');
};

/** Toutes les fonctionnalités sont chargées à la demande (PLAN § 6.1). R2 et R3 ne sont pas routées en 1.0. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'splash' },
  { path: 'splash', loadComponent: () => import('./features/splash/splash.page').then((m) => m.SplashPage) },
  {
    path: 'onboarding',
    loadComponent: () => import('./features/onboarding/onboarding.page').then((m) => m.OnboardingPage),
  },
  {
    path: 'permission',
    loadComponent: () => import('./features/permission/permission.page').then((m) => m.PermissionPage),
  },
  {
    path: 'tabs',
    canActivate: [onboardingDone],
    loadComponent: () => import('./features/tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: 'map', loadComponent: () => import('./features/map/map.page').then((m) => m.MapPage) },
      { path: 'duty', loadComponent: () => import('./features/duty/duty.page').then((m) => m.DutyPage) },
      {
        path: 'favorites',
        loadComponent: () => import('./features/favorites/favorites.page').then((m) => m.FavoritesPage),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
      },
      { path: '', pathMatch: 'full', redirectTo: 'map' },
    ],
  },
  { path: 'search', loadComponent: () => import('./features/search/search.page').then((m) => m.SearchPage) },
  {
    path: 'pharmacy/:lpId',
    loadComponent: () => import('./features/pharmacy/pharmacy.page').then((m) => m.PharmacyPage),
  },
  { path: 'route/:lpId', loadComponent: () => import('./features/route/route.page').then((m) => m.RoutePage) },
  { path: 'navigate/:lpId', loadComponent: () => import('./features/route/navigate.page').then((m) => m.NavigatePage) },
  { path: 'arrived/:lpId', loadComponent: () => import('./features/route/arrived.page').then((m) => m.ArrivedPage) },
  { path: 'report/:lpId', loadComponent: () => import('./features/report/report.page').then((m) => m.ReportPage) },
  { path: 'legal/:doc', loadComponent: () => import('./features/legal/legal.page').then((m) => m.LegalPage) },
  {
    path: 'help/status',
    loadComponent: () => import('./features/legal/help-status.page').then((m) => m.HelpStatusPage),
  },
  {
    path: 'diagnostics',
    loadComponent: () => import('./features/diagnostics/diagnostics.page').then((m) => m.DiagnosticsPage),
  },
  { path: '**', redirectTo: 'splash' },
];
