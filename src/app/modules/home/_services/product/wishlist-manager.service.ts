import {
  from as wishlistFrom
} from 'rxjs';

import {
  concatMap as wishlistConcatMap,
  toArray as wishlistToArray
} from 'rxjs/operators';

import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of, throwError, defer } from 'rxjs';
import { catchError, map, switchMap, finalize } from 'rxjs/operators';
import { WishlistService } from '../../../ecommerce-guest/_service/wishlist.service';
import { AuthService } from '../../../auth-profile/_services/auth.service';
import { Router } from '@angular/router';

declare function alertSuccess(message: string): void;
declare function alertDanger(message: string): void;

export interface WishlistItem {
  id?: string;
  user: string;
  product: any;
  type_discount?: string | null;
  discount: number;
  cantidad: number;
  variedad?: string | null;
  code_cupon?: string | null;
  code_discount?: string | null;
  price_unitario: number;
  subtotal: number;
  total: number;
}

export interface WishlistData {
  items: WishlistItem[];
  totalItems: number;
  totalAmount: number;
}

export interface WishlistOperationResult {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
}

@Injectable({
  providedIn: 'root'
})
export class WishlistManagerService {

  private readonly GUEST_STORAGE_KEY = 'wishlist';
  private readonly MAX_GUEST_ITEMS = 100;
  private operationPending = false;
  private hydrationPending = false;

  private hydratedSession: string | null = null;
  private activeWishlistSession: string | null = null;
  private hydrationVersion = 0;

  private hydrationState = new BehaviorSubject<
    'loading' | 'success' | 'empty' | 'error'
  >('loading');

  public readonly hydrationState$ =
    this.hydrationState.asObservable();


  public hydrateWishlist(): Observable<WishlistOperationResult> {
    return defer(() => {
      const session = this.getSessionKey();

      if (this.activeWishlistSession !== session) {
        this.activeWishlistSession = session;
        this.hydratedSession = null;
        this.hydrationVersion++;
        this.hydrationState.next('loading');
        this.wishlistService.resetWishlist();
      }

      const hasPendingGuestMerge =
        session !== 'guest' &&
        this.readGuestWishlist().length > 0;

      if (
        this.hydratedSession === session &&
        !hasPendingGuestMerge
      ) {
        return of({
          success: true,
          message: 'Favoritos sincronizados'
        });
      }

      if (this.operationPending) {
        this.hydrationPending = true;

        return of({
          success: false,
          message: 'Hidratacion pendiente',
          error: 'OPERATION_PENDING'
        });
      }

      this.hydrationPending = false;
      this.hydrationState.next('loading');

      const version = this.hydrationVersion;

      return this.runWishlistOperation(() => {
        const user = this.getCurrentUser();
        const guest = session === 'guest';
        const ids = guest ? this.readGuestWishlist() : [];

        const request$ = guest && ids.length === 0
          ? of({ wishlists: [] })
          : this.wishlistService.listWishlists(
              guest ? null : user._id,
              Date.now(),
              ids
            );

        return request$.pipe(
          switchMap((resp: any) => {
            if (guest) {
              return of(resp);
            }

            return this.mergeGuestWishlist(
              user, session, version, resp
            );
          }),
          map((resp: any) => {
            if (
              this.getSessionKey() !== session ||
              this.hydrationVersion !== version
            ) {
              return {
                success: false,
                message: 'La sesion ha cambiado',
                error: 'SESSION_CHANGED'
              };
            }

            if (!Array.isArray(resp?.wishlists)) {
              throw new Error('Invalid wishlist response');
            }

            this.wishlistService.replaceWishlist(resp.wishlists);
            this.hydratedSession = session;

            this.hydrationState.next(
              resp.wishlists.length ? 'success' : 'empty'
            );

            return {
              success: true,
              message: 'Favoritos sincronizados',
              data: resp.wishlists
            };
          })
        );
      }).pipe(
        map(result => {
          if (
            !result.success &&
            result.error !== 'SESSION_CHANGED' &&
            result.error !== 'OPERATION_PENDING' &&
            this.getSessionKey() === session &&
            this.hydrationVersion === version
          ) {
            this.hydrationState.next('error');
          }

          return result;
        })
      );
    });
  }


  private mergeGuestWishlist(
    user: any,
    session: string,
    version: number,
    response: any
  ): Observable<any> {

    const assertSession = (): void => {
      if (
        this.getSessionKey() !== session ||
        this.hydrationVersion !== version
      ) {
        throw new Error('SESSION_CHANGED');
      }
    };

    assertSession();

    if (!Array.isArray(response?.wishlists)) {
      throw new Error('Invalid authenticated wishlist');
    }

    const guestIds = this.readGuestWishlist();

    if (!guestIds.length) {
      return of(response);
    }

    const existingIds = new Set<number>(
      response.wishlists.map(
        (item: any) => Number(item?.product?._id)
      )
    );

    const missingIds = guestIds.filter(
      id => !existingIds.has(id)
    );

    const products$ = missingIds.length
      ? this.wishlistService.listWishlists(
          null, '', missingIds
        )
      : of({ wishlists: [] });

    return products$.pipe(
      switchMap((guestResponse: any) => {
        assertSession();

        if (!Array.isArray(guestResponse?.wishlists)) {
          throw new Error('Invalid guest wishlist');
        }

        const products = new Map<number, any>();

        guestResponse.wishlists.forEach((item: any) => {
          const product = item?.product;
          const id = Number(product?._id);

          if (missingIds.includes(id)) {
            products.set(id, product);
          }
        });

        return wishlistFrom(missingIds).pipe(
          wishlistConcatMap(productId => {
            assertSession();

            const product = products.get(productId);

            if (!product) {
              return of(null);
            }

            const validation = this.validateProduct(product);

            if (!validation.success) {
              return of(null);
            }

            const data = this.prepareWishlistData(
              product, null, user
            );

            return this.wishlistService.registerWishlist(data);
          }),
          wishlistToArray()
        );
      }),

      // Confirmar persistencia real desde la API.

      switchMap(() => {
        assertSession();

        return this.wishlistService.listWishlists(
          user._id, Date.now()
        );
      }),

      map((confirmed: any) => {
        assertSession();

        if (!Array.isArray(confirmed?.wishlists)) {
          throw new Error('Invalid wishlist confirmation');
        }

        const confirmedIds = new Set<number>(
          confirmed.wishlists.map(
            (item: any) => Number(item?.product?._id)
          )
        );

        // Eliminar exclusivamente los IDs sincronizados.
        // Conservar productos pendientes o no disponibles.

        const originalIds = new Set<number>(guestIds);

        const remainingIds = this.readGuestWishlist().filter(
          id => !originalIds.has(id) || !confirmedIds.has(id)
        );

        if (!this.writeGuestWishlist(remainingIds)) {
          throw new Error('WISHLIST_STORAGE_ERROR');
        }

        return confirmed;
      })
    );
  }

  private getSessionKey(): string {
    const user = this.getCurrentUser();

    return user?.email && user?._id && this.authService.token
      ? 'user:' + user._id
      : 'guest';
  }

  private runWishlistOperation(
    operation: () => Observable<WishlistOperationResult>
  ): Observable<WishlistOperationResult> {
    return defer(() => {
      if (this.operationPending) {
        return of({
          success: false,
          message: 'Operación en curso',
          error: 'OPERATION_PENDING'
        });
      }

      this.operationPending = true;

      return defer(operation).pipe(
        catchError(() => of({
          success: false,
          message: 'No se pudieron actualizar los favoritos',
          error: 'WISHLIST_ERROR'
        })),
        finalize(() => {
          this.operationPending = false;

          if (this.hydrationPending) {
            this.hydrationPending = false;

            this.hydrateWishlist().subscribe(result => {
              if (!result.success &&
                  result.error !== 'OPERATION_PENDING') {
                console.warn(result.message);
              }
            });
          }
        })
      );
    });
  }

  private toggleGuestProduct(
    productId: number,
    session: string,
    removeOnly = false
  ): Observable<WishlistOperationResult> {
    const current = this.readGuestWishlist();
    const exists = current.includes(productId);

    if (removeOnly && !exists) {
      return of({
        success: true,
        message: 'Producto no guardado'
      });
    }

    if (!exists && current.length >= this.MAX_GUEST_ITEMS) {
      return of({
        success: false,
        message: 'Has alcanzado el límite de favoritos',
        error: 'WISHLIST_LIMIT'
      });
    }

    const next = exists
      ? current.filter(id => id !== productId)
      : [productId, ...current];

    return this.wishlistService.listWishlists(
      null, '', next
    ).pipe(
      map((resp: any) => {
        if (this.getSessionKey() !== session) {
          return {
            success: false,
            message: 'La sesión ha cambiado',
            error: 'SESSION_CHANGED'
          };
        }

        if (!Array.isArray(resp?.wishlists)) {
          throw new Error('Invalid wishlist response');
        }

        if (!exists && !resp.wishlists.some(
          (item: any) => Number(item?.product?._id) === productId
        )) {
          return {
            success: false,
            message: 'Producto no disponible',
            error: 'PRODUCT_UNAVAILABLE'
          };
        }

        if (!this.writeGuestWishlist(next)) {
          return {
            success: false,
            message: 'No se pudieron guardar los favoritos',
            error: 'STORAGE_ERROR'
          };
        }

        this.wishlistService.replaceWishlist(resp.wishlists);

        return {
          success: true,
          message: exists
            ? 'Producto eliminado de favoritos'
            : 'Producto añadido a favoritos',
          data: resp.wishlists
        };
      })
    );
  }

  private normalizeProductIds(items: any[]): number[] {
    const ids = items
      .map(item => {
        const value = typeof item === 'object'
          ? item?.product?._id ?? item?.product ?? item?._id
          : item;

        return Number(value);
      })
      .filter(id =>
        Number.isSafeInteger(id) &&
        id > 0 &&
        id <= 2147483647
      );

    return Array.from(new Set(ids))
      .slice(0, this.MAX_GUEST_ITEMS);
  }

  private readGuestWishlist(): number[] {
    try {
      const raw = localStorage.getItem(this.GUEST_STORAGE_KEY);
      const items = JSON.parse(raw || '[]');

      return Array.isArray(items)
        ? this.normalizeProductIds(items)
        : [];
    } catch {
      return [];
    }
  }

  private writeGuestWishlist(items: number[]): boolean {
    try {
      const ids = this.normalizeProductIds(items);

      localStorage.setItem(
        this.GUEST_STORAGE_KEY,
        JSON.stringify(ids)
      );

      return true;
    } catch {
      return false;
    }
  }


  private _wishlistData = new BehaviorSubject<WishlistData>({
    items: [],
    totalItems: 0,
    totalAmount: 0
  });

  public wishlistData$: Observable<WishlistData> = this._wishlistData.asObservable();

  constructor(
    private wishlistService: WishlistService,
    private authService: AuthService,
    private router: Router
  ) {
    this.initializeWishlistSubscription();
  }

  /**
   * Inicializa la suscripción al servicio de wishlist existente
   */
  private initializeWishlistSubscription(): void {
    this.wishlistService.currenteDataWishlist$.subscribe((resp: any) => {
      const wishlistData: WishlistData = {
        items: resp || [],
        totalItems: resp?.length || 0,
        totalAmount: this.calculateTotalAmount(resp || [])
      };
      this._wishlistData.next(wishlistData);
    });
  }

  /**
   * Calcula el monto total de la wishlist
   * @param items - Lista de items de la wishlist
   * @returns Monto total
   */
  private calculateTotalAmount(items: any[]): number {
    return items.reduce((sum: number, item: any) => sum + parseFloat(item.total || 0), 0);
  }

  /**
   * Agrega un producto a la wishlist con validaciones avanzadas
   * @param product - Producto a agregar
   * @param flashSale - Información de Flash Sale (opcional)
   * @param locale - Locale actual
   * @param country - País actual
   * @returns Observable con el resultado de la operación
   */
  addToWishlist(
    product: any,
    flashSale: any = null,
    locale: string,
    country: string
  ): Observable<WishlistOperationResult> {
    return this.runWishlistOperation(() => {
      const productId = Number(product?._id);

      if (
        !Number.isSafeInteger(productId) ||
        productId <= 0 ||
        productId > 2147483647
      ) {
        return of({
          success: false,
          message: 'Producto inválido',
          error: 'INVALID_PRODUCT'
        });
      }

      const session = this.getSessionKey();

      if (session === 'guest') {
        return this.toggleGuestProduct(productId, session);
      }

      const existing = this.wishlistService.wishlist.value.find(
        item => Number(item?.product?._id) === productId
      );

      if (existing) {
        return this.removeAuthenticatedProduct(
          existing, session
        );
      }

      const validation = this.validateProduct(product);

      if (!validation.success) {
        return of(validation);
      }

      const user = this.getCurrentUser();

      const data = this.prepareWishlistData(
        product, flashSale, user
      );

      return this.wishlistService.registerWishlist(data).pipe(
        map((resp: any) => {
          if (this.getSessionKey() !== session) {
            return {
              success: false,
              message: 'La sesión ha cambiado',
              error: 'SESSION_CHANGED'
            };
          }

          if (resp?.message == 403 || !resp?.wishlist?.product?._id) {
            return {
              success: false,
              message: resp?.message_text ||
                'No se pudo guardar el producto',
              error: 'REGISTER_FAILED'
            };
          }

          this.wishlistService.changeWishlist(resp.wishlist);

          return {
            success: true,
            message: resp.message_text ||
              'Producto añadido a favoritos',
            data: resp.wishlist
          };
        })
      );
    });
  }

  /**
   * Valida el producto antes de agregarlo a la wishlist
   * @param product - Producto a validar
   * @returns Resultado de validación
   */
  private validateProduct(product: any): WishlistOperationResult {
    if (!product || !product._id) {
      return {
        success: false,
        message: 'Producto inválido',
        error: 'INVALID_PRODUCT'
      };
    }

    if (!product.price_usd || product.price_usd <= 0) {
      return {
        success: false,
        message: 'Precio del producto inválido',
        error: 'INVALID_PRICE'
      };
    }

    return {
      success: true,
      message: 'Producto válido'
    };
  }

  /**
   * Prepara los datos para enviar a la wishlist
   * @param product - Producto
   * @param flashSale - Flash Sale
   * @param user - Usuario
   * @returns Datos preparados
   */
  private prepareWishlistData(product: any, flashSale: any, user: any): WishlistItem {
    const variedad_selected = this.getAvailableVariedad(product);
    const discount = this.calculateDiscount(product, flashSale);
    const subtotal = product.price_usd - discount;

    return {
      user: user._id,
      product: product._id,
      type_discount: flashSale?.type_discount || null,
      discount: flashSale?.discount || 0,
      cantidad: 1,
      variedad: variedad_selected?.id || null,
      code_cupon: null,
      code_discount: flashSale?._id || null,
      price_unitario: product.price_usd,
      subtotal: subtotal,
      total: subtotal * 1
    };
  }

  /**
   * Obtiene la primera variedad disponible del producto
   * @param product - Producto
   * @returns Variedad disponible o null
   */
  private getAvailableVariedad(product: any): any {
    if (!product.variedades || !Array.isArray(product.variedades)) {
      return null;
    }
    return product.variedades.find((v: any) => v.stock > 0) || null;
  }

  /**
   * Calcula el descuento aplicable
   * @param product - Producto
   * @param flashSale - Flash Sale
   * @returns Monto del descuento
   */
  private calculateDiscount(product: any, flashSale: any): number {
    if (!flashSale) return 0;
    
    if (flashSale.type_discount === 'percentage') {
      return (product.price_usd * flashSale.discount) / 100;
    } else if (flashSale.type_discount === 'fixed') {
      return flashSale.discount;
    }
    
    return 0;
  }

  /**
   * Obtiene el usuario actual desde localStorage o el servicio
   * @returns Usuario actual o null
   */
  private getCurrentUser(): any {
    try {
      const userFromStorage = localStorage.getItem('user');
      return userFromStorage ? JSON.parse(userFromStorage) : null;
    } catch (error) {
      console.error('Error parsing user from localStorage:', error);
      return null;
    }
  }

  /**
   * Remueve un producto de la wishlist
   * @param productId - ID del producto a remover
   * @returns Observable con el resultado
   */
  removeFromWishlist(
    productId: string
  ): Observable<WishlistOperationResult> {
    return this.runWishlistOperation(() => {
      const id = Number(productId);
      const session = this.getSessionKey();

      if (!Number.isSafeInteger(id) || id <= 0) {
        return of({
          success: false,
          message: 'Producto inválido',
          error: 'INVALID_PRODUCT'
        });
      }

      if (session === 'guest') {
        return this.toggleGuestProduct(id, session, true);
      }

      const existing = this.wishlistService.wishlist.value.find(
        item => Number(item?.product?._id) === id
      );

      if (!existing) {
        return of({
          success: true,
          message: 'Producto no guardado'
        });
      }

      return this.removeAuthenticatedProduct(
        existing, session
      );
    });
  }

  private removeAuthenticatedProduct(
    item: any,
    session: string
  ): Observable<WishlistOperationResult> {
    if (item?._id == null) {
      return of({
        success: false,
        message: 'Favorito inválido',
        error: 'INVALID_WISHLIST'
      });
    }

    return this.wishlistService.deleteWishlist(item._id).pipe(
      map((resp: any) => {
        if (this.getSessionKey() !== session) {
          return {
            success: false,
            message: 'La sesión ha cambiado',
            error: 'SESSION_CHANGED'
          };
        }

        if (Number(resp?.message) >= 400) {
          return {
            success: false,
            message: resp.message_text ||
              'No se pudo eliminar el favorito',
            error: 'DELETE_FAILED'
          };
        }

        this.wishlistService.removeItemWishlist(item);

        return {
          success: true,
          message: 'Producto eliminado de favoritos',
          data: item
        };
      })
    );
  }

  /**
   * Verifica si un producto está en la wishlist
   * @param productId - ID del producto
   * @returns true si está en la wishlist
   */
  isInWishlist(productId: string): Observable<boolean> {
    return this.wishlistData$.pipe(
      map(data => data.items.some(item =>
        item?.product?._id != null &&
        String(item.product._id) === String(productId)
      ))
    );
  }

  /**
   * Obtiene el número total de items en la wishlist
   * @returns Observable con el número de items
   */
  getTotalItems(): Observable<number> {
    return this.wishlistData$.pipe(
      map(data => data.totalItems)
    );
  }

  /**
   * Obtiene el monto total de la wishlist
   * @returns Observable con el monto total
   */
  getTotalAmount(): Observable<number> {
    return this.wishlistData$.pipe(
      map(data => data.totalAmount)
    );
  }

  /**
   * Obtiene todos los items de la wishlist
   * @returns Observable con los items
   */
  getWishlistItems(): Observable<WishlistItem[]> {
    return this.wishlistData$.pipe(
      map(data => data.items)
    );
  }

  /**
   * Limpia la wishlist
   */
  clearWishlist(): void {
    this.wishlistService.resetWishlist();
  }

  /**
   * Actualiza la wishlist con nuevos datos
   * @param items - Nuevos items de la wishlist
   */
  updateWishlist(items: any[]): void {
    this.wishlistService.replaceWishlist(items);
  }

  /**
   * Obtiene el estado actual de la wishlist
   * @returns Estado actual de la wishlist
   */
  isFavoriteNow(productId: any): boolean {
    if (productId == null) return false;

    return this.getCurrentWishlistData().items.some(
      item => item?.product?._id != null &&
        String(item.product._id) === String(productId)
    );
  }

  getCurrentWishlistData(): WishlistData {
    return this._wishlistData.value;
  }
}