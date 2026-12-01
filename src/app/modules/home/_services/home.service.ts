import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  finalize,
  tap,
  defer,
  map,
  shareReplay,
  Observable
} from 'rxjs';
import { BehaviorSubject } from 'rxjs/internal/BehaviorSubject';
import { URL_SERVICE } from 'src/app/config/config';

@Injectable({
  providedIn: 'root'
})
export class HomeService {

  private loadingSubject = new BehaviorSubject<boolean>(false); // Para manejar el estado de carga
  public loading$ = this.loadingSubject.asObservable();

  private hasProductsSubject = new BehaviorSubject<boolean>(false);
  public hasProducts$ = this.hasProductsSubject.asObservable();

  private currentHomeRequest$: Observable<any> | null = null;

  public listCurrentHome(): Observable<any> {
    return defer(() => {
      if (!this.currentHomeRequest$) {
        this.currentHomeRequest$ = this.listHome(Date.now()).pipe(
          finalize(() => {
            this.currentHomeRequest$ = null;
          }),
          shareReplay({
            bufferSize: 1,
            refCount: true
          })
        );
      }

      return this.currentHomeRequest$.pipe(
        map(response => JSON.parse(JSON.stringify(response)))
      );
    });
  }

  constructor(
    public _http: HttpClient
  ) { }

  listHome(TIME_NOW:any = "") {

    // Inicia el loading
    this.loadingSubject.next(true);
    let URL = URL_SERVICE+"home/list?TIME_NOW="+TIME_NOW;
    //return this._http.get(URL);
    return this._http.get(URL).pipe(
      tap({
        next: (resp: any) => {
          this.hasProductsSubject.next(
            Array.isArray(resp?.our_products) &&
            resp.our_products.length > 0
          );
        },
        error: () => {
          this.hasProductsSubject.next(false);
        }
      }),
      finalize(() => this.loadingSubject.next(false)) // Finaliza el loading cuando termina la llamada
    );
    
  }
}
