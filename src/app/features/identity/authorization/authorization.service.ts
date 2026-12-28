import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, catchError, defer, firstValueFrom, map, Observable, of, switchMap, tap, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { BaseChatService } from '../../chat/abstract/base-chat.service';

@Injectable({
  providedIn: 'root'
})
export class AuthorizationService {
  http = inject(HttpClient)
  router = inject(Router)
  baseApiUrl = environment.apiUrl

  private authState = new BehaviorSubject<boolean>(false)

  checkAuth() {
    return this.http.get<{ username: string }>(`${this.baseApiUrl}authentication/me`, {
      withCredentials: true
    }).pipe(
      map(() => {
        this.authState.next(true)
        return true
      }),
      catchError(() => {
        this.authState.next(false)
        return of(false)
      })
    )
  }

  isAuthenticated() {
    return this.authState.asObservable();
  }

  resetAuthState() {
    void BaseChatService.disconnect()
    this.authState.next(false)
  }

  postLogin(payload: { usernameOrEmail: string, Password: string }) {
    return this.http.post(`${this.baseApiUrl}authentication/login`, payload, {
      withCredentials: true
    }).pipe(
      switchMap(() => {
        return this.http.get(`${this.baseApiUrl}authentication/csrf`, {
          withCredentials: true
        })
      }),
      tap(() => {
        void BaseChatService.disconnect()
        this.authState.next(true)
      })
    )
  }

  registerLogin(payload: { email: string, username: string, password: string }) {
    return this.http.post(`${this.baseApiUrl}registration/register`, payload, {
      withCredentials: true
    })
  }

  refreshToken() {
    const refresh$ = this.http.post(`${this.baseApiUrl}authentication/refresh`, {}, { withCredentials: true }).pipe(
      switchMap(() => {
        return this.http.get(`${this.baseApiUrl}authentication/csrf`, {
          withCredentials: true
        })
      })
    )

    return this.oneTabAtATime(refresh$).pipe(
      tap(() => this.authState.next(true)),
      map(() => true),
      catchError((err) => {
        this.resetAuthState()
        // The session is already invalid, so POST logout would just answer 401: only redirect.
        this.router.navigate(['/login']).then()
        return throwError(() => err);
      })
    )
  }

  private oneTabAtATime<T>(request$: Observable<T>): Observable<unknown> {
    if (!navigator.locks) return request$
    return defer(() => navigator.locks.request('auth-refresh', () => firstValueFrom(request$)))
  }

  logout() {
    return this.http.post(`${this.baseApiUrl}authentication/logout`, {}, { withCredentials: true })
      .pipe(
        tap(() => this.resetAuthState()),
        map(() => true),
        catchError(() => {
          this.resetAuthState();
          return of(false);
        })
      );
  }

  logoutUser() {
    this.logout().subscribe(() => {
      this.router.navigate(['/login']).then();
    });
  }
}
