import { Injectable } from '@angular/core';
import { BehaviorSubject, combineLatest, finalize, Observable, tap } from 'rxjs';
import { AuthService } from '../../auth-profile/_services/auth.service';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { URL_SERVICE } from 'src/app/config/config';

interface CartResponse {
  carts: any[]; // Cambia `any` por el tipo específico de los artículos de tu carrito.
}

type CartSynchronizationState =
  'synchronized' | 'outOfSync' | 'recovering';

@Injectable({
  providedIn: 'root'
})
export class CartService {

  public cartKey = 'cart';
  public cacheName = 'SHOPIN_CART_CACHE';

  private loadingSubject = new BehaviorSubject<boolean>(false); // Para manejar el estado de carga
  public loading$ = this.loadingSubject.asObservable();

  public cart = new BehaviorSubject<Array<any>>([]);
  public currenteDataCart$ = this.cart.asObservable();

  // Shared transactional state for Cart and Minicart.
  private pendingCartItems = new Map<string, 'quantity' | 'remove'>();

  private pendingCartOperation:
    'applyCoupon' | 'removeCoupon' | null = null;

  // Shared cart session identity.
  private cartSessionIdentity: string | null = null;
  private cartSessionVersion = 0;

  getCartSessionVersion(): number {
    return this.cartSessionVersion;
  }

  isCurrentCartSession(version: number): boolean {
    return this.cartSessionVersion === version;
  }

  updateCartSessionIdentity(identity: string | null): void {
    if (this.cartSessionIdentity === identity) {
      return;
    }

    this.cartSessionIdentity = identity;
    this.cartSessionVersion++;

    this.pendingCartItems.clear();
    this.pendingCartOperation = null;

    this.synchronizationSubject.next('synchronized');
    this.resetCart();
  }

  // Shared synchronization state for Cart and Minicart.
  private synchronizationSubject =
    new BehaviorSubject<CartSynchronizationState>('synchronized');

  public synchronization$ =
    this.synchronizationSubject.asObservable();

  isCartSynchronizationBlocked(): boolean {
    return this.synchronizationSubject.getValue() !== 'synchronized';
  }

  isCartOutOfSync(): boolean {
    return this.synchronizationSubject.getValue() === 'outOfSync';
  }

  isCartRecovering(): boolean {
    return this.synchronizationSubject.getValue() === 'recovering';
  }

  markCartOutOfSync(): void {
    this.synchronizationSubject.next('outOfSync');
  }

  beginCartRecovery(): boolean {
    if (
      !this.isCartOutOfSync() ||
      this.isCartOperationPending() ||
      this.hasPendingCartItems()
    ) {
      return false;
    }

    this.synchronizationSubject.next('recovering');
    return true;
  }

  completeCartRecovery(carts: any[]): void {
    if (!this.isCartRecovering()) {
      return;
    }

    this.replaceCart(carts);
    this.synchronizationSubject.next('synchronized');
  }

  failCartRecovery(): void {
    if (this.isCartRecovering()) {
      this.markCartOutOfSync();
    }
  }

  hasPendingCartItems(): boolean {
    return this.pendingCartItems.size > 0;
  }

  isCartOperationPending(): boolean {
    return this.pendingCartOperation !== null;
  }

  isCouponApplying(): boolean {
    return this.pendingCartOperation === 'applyCoupon';
  }

  isCouponRemoving(): boolean {
    return this.pendingCartOperation === 'removeCoupon';
  }

  beginCartOperation(
    operation: 'applyCoupon' | 'removeCoupon'
  ): boolean {
    if (
      this.isCartSynchronizationBlocked() ||
      this.isCartOperationPending() ||
      this.hasPendingCartItems()
    ) {
      return false;
    }

    this.pendingCartOperation = operation;
    return true;
  }

  endCartOperation(): void {
    this.pendingCartOperation = null;
  }

  isCartItemPending(cartId: string | number): boolean {
    return this.isCartSynchronizationBlocked() ||
      this.isCartOperationPending() ||
      this.pendingCartItems.has(String(cartId));
  }

  beginCartItemOperation(
    cartId: string | number,
    operation: 'quantity' | 'remove' = 'quantity'
  ): boolean {
    const key = String(cartId);

    if (
      this.isCartSynchronizationBlocked() ||
      this.isCartOperationPending() ||
      this.pendingCartItems.has(key)
    ) {
      return false;
    }

    this.pendingCartItems.set(key, operation);
    return true;
  }

  isCartItemRemoving(cartId: string | number): boolean {
    return this.pendingCartItems.get(String(cartId)) === 'remove';
  }

  isCartItemUpdatingQuantity(cartId: string | number): boolean {
    return this.pendingCartItems.get(String(cartId)) === 'quantity';
  }

  endCartItemOperation(cartId: string | number): void {
    this.pendingCartItems.delete(String(cartId));
  }

  
  constructor(
    public _authService: AuthService,
    public _http: HttpClient
  ) {
    this.observeCartSession();
  }

  private observeCartSession(): void {
    combineLatest([
      this._authService.user,
      this._authService.userGuest
    ]).subscribe(([user, userGuest]) => {
      let identity: string | null = null;

      if (user) {
        if (user._id != null) {
          identity = `user:${user._id}`;
        }
      } else if (userGuest?.session_id) {
        identity = `guest:${userGuest.session_id}`;
      }

      this.updateCartSessionIdentity(identity);
    });
  }


  /**
   * ----------------------------------------------------------------
   * -               CART SERVICE                                   - 
   * ----------------------------------------------------------------
   **/
  changeCart(DATACART:any) {
    let listCart = this.cart.getValue();
    let INDEX = listCart.findIndex((item:any) => item._id == DATACART._id);
    if (INDEX != -1) {
      listCart[INDEX] = DATACART;
    } else {
      listCart.unshift(DATACART);
    }
    this.cart.next(listCart);
  }

  // Publish a complete server-confirmed cart in one emission.
  replaceCart(carts: any[]): void {
    if (!Array.isArray(carts)) {
      throw new Error('Invalid cart response');
    }

    this.cart.next([...carts]);
  }

  resetCart() {
    let listCart:any = [];
    this.cart.next(listCart);
  }

  removeItemCart(DATACART:any) {
    let listCart = this.cart.getValue();
    let INDEX = listCart.findIndex((item:any) => item._id == DATACART._id);
    if (INDEX != -1) {
      listCart.splice(INDEX, 1);
    }
    this.cart.next(listCart);
  }

  registerCart(data:any) {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/register";
    return this._http.post(URL, data, {headers: headers}).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  // updateCart(data:any) {
  //   this.loadingSubject.next(true);
  //   let headers = new HttpHeaders({'token': this._authService.token});
  //   let URL = URL_SERVICE+"cart/update";
  //   return this._http.put(URL, data, {headers: headers}).pipe(
  //     finalize(() => this.loadingSubject.next(false)) 
  //   );
  // }

  updateCart(data:any) {
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/update";
    return this._http.put(URL, data, {headers}); // nada de show/hide
  }

  listCarts(user_id:any): Observable<CartResponse> {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/list?user_id="+user_id; 
    return this._http.get<CartResponse>(URL, {headers}).pipe(
      finalize(() => this.loadingSubject.next(false))
    );
  }

  deleteCart(cart_id:any) {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/delete/"+cart_id;
    return this._http.delete(URL, {headers: headers}).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  deleteAllCart(user_id: any) {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE + "cart/delete-all/" + user_id;
    return this._http.delete(URL, { headers: headers }).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  apllyCupon(data:any) {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/aplly_cupon";
    return this._http.post(URL, data, {headers: headers}).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  removeCupon(data:any) {
    this.loadingSubject.next(true);
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"cart/remove_cupon";
    return this._http.post(URL, data, {headers: headers}).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  searchProduct(data:any) {
    this.loadingSubject.next(true);
    //let headers = new HttpHeaders({'token': this._authService.token});
    let headers = this._authService.token 
      ? new HttpHeaders({ 'token': this._authService.token }) 
      : undefined;

    let TIME_NOW = new Date().getTime();
    let URL = URL_SERVICE+"home/search_product?TIME_NOW="+TIME_NOW;

    return this._http.post(URL, data, {headers: headers}).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  syncCartWithBackend(data: any[], userId: any) {
    this.loadingSubject.next(true);
    const headers = this.getGuestHeaders().set(
      'token',
      this._authService.token
    );

    const URL = URL_SERVICE + "cart/merge";

    return this._http.post(URL, {}, { headers }).pipe(
        finalize(() => this.loadingSubject.next(false)),
        tap((response: any) => {
            if (response && response.carts) {
                // Actualiza el carrito con los productos sincronizados
                response.carts.forEach((cart: any) => this.changeCart(cart));
            }
        })
    );
  }


  /**
   * ----------------------------------------------------------------
   * -               CART CACHE SERVICE                             - 
   * ----------------------------------------------------------------
  **/
  private getGuestHeaders(): HttpHeaders {
    try {
      const rawGuest = localStorage.getItem('user_guest');

      if (!rawGuest) {
        return new HttpHeaders();
      }

      const guest = JSON.parse(rawGuest);
      const sessionId = guest?.session_id;

      if (
        typeof sessionId !== 'string' ||
        !/^[a-f0-9]{32}$/.test(sessionId)
      ) {
        return new HttpHeaders();
      }

      return new HttpHeaders({
        'X-Guest-Session': sessionId
      });
    } catch {
      return new HttpHeaders();
    }
  }

  listCartsCache(isGuest:any): Observable<CartResponse> {
    this.loadingSubject.next(true);
    let URL = URL_SERVICE+"cartCache/list";
    return this._http.get<CartResponse>(URL, {
      headers: this.getGuestHeaders()
    }).pipe(
      finalize(() => this.loadingSubject.next(false))
    );
  }

  registerCartCache(data:any) {
    this.loadingSubject.next(true);
    let URL = URL_SERVICE+"cartCache/register";
    return this._http.post(URL, data, {
      headers: this.getGuestHeaders()
    }).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  updateCartCache(data:any) {
    let URL = URL_SERVICE+"cartCache/update";
    return this._http.put(URL, data, {
      headers: this.getGuestHeaders()
    });
  }

  // syncCart(data: any[], userId: any) {
  //   return this.syncCartWithBackend(data, userId).pipe(
  //     tap((response: any) => {
  //       if (response.carts) {
  //         response.carts.forEach((cart: any) => this.changeCart(cart)); // Actualiza el carrito con los datos sincronizados
  //       }
  //     })
  //   );
  // }
  
  deleteCartCache(cart_id:any) {
    this.loadingSubject.next(true);
    let URL = URL_SERVICE+"cartCache/delete/"+cart_id;
    return this._http.delete(URL, {
      headers: this.getGuestHeaders()
    }).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }

  deleteAllCartCache(isGuest: any) {
    this.loadingSubject.next(true);
    let URL = URL_SERVICE + "cartCache/delete-all/" + isGuest;
    return this._http.delete(URL, {
      headers: this.getGuestHeaders()
    }).pipe(
      finalize(() => this.loadingSubject.next(false)) 
    );
  }
}
