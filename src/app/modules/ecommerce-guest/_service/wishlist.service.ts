import { Injectable } from '@angular/core';
import { BehaviorSubject, defer, finalize } from 'rxjs';
import { AuthService } from '../../auth-profile/_services/auth.service';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { URL_SERVICE } from 'src/app/config/config';

@Injectable({
  providedIn: 'root'
})
export class WishlistService {

  private loadingSubject = new BehaviorSubject<boolean>(false); // Para manejar el estado de carga
  public loading$ = this.loadingSubject.asObservable();

  public wishlist = new BehaviorSubject<Array<any>>([]);
  public currenteDataWishlist$ = this.wishlist.asObservable();
  constructor(
    public _authService: AuthService,
    public _http: HttpClient,
  ) { }

  // ----- WISHLIST ---------

  changeWishlist(WISHLIST: any) {
    const productId = WISHLIST?.product?._id;

    if (productId == null) {
      return;
    }

    const items = [...this.wishlist.getValue()];

    const index = items.findIndex(
      item => String(item?.product?._id) === String(productId)
    );

    if (index !== -1) {
      items[index] = WISHLIST;
    } else {
      items.unshift(WISHLIST);
    }

    this.wishlist.next(items);
  }

  replaceWishlist(items: any[]): void {
    const unique = new Map<string, any>();

    for (const item of items) {
      const productId = item?.product?._id;

      if (productId != null) {
        unique.set(String(productId), item);
      }
    }

    this.wishlist.next(Array.from(unique.values()));
  }

  resetWishlist() {
    let listWishlist:any = [];
    this.wishlist.next(listWishlist);
  }

  listWishlists(
    user_id: any,
    TIME_NOW: any = "",
    productIds: any[] = []
  ) {
    return defer(() => {
      this.loadingSubject.next(true);

      let headers = new HttpHeaders();
      let params = new HttpParams();
      let URL = URL_SERVICE + "wishlist/guest";

      if (user_id) {
        URL = URL_SERVICE + "wishlist/list";

        if (this._authService.token) {
          headers = headers.set(
            'token',
            this._authService.token
          );
        }

        params = params.set('TIME_NOW', String(TIME_NOW));

      } else if (productIds.length > 0) {
        params = params.set(
          'productIds',
          productIds.join(',')
        );
      }

      return this._http.get(URL, { headers, params }).pipe(
        finalize(() => this.loadingSubject.next(false))
      );
    });
  }

  removeItemWishlist(WISHLIST: any) {
    const productId = WISHLIST?.product?._id;

    if (productId == null) {
      return;
    }

    const items = this.wishlist.getValue().filter(
      item => String(item?.product?._id) !== String(productId)
    );

    this.wishlist.next(items);
  }

  registerWishlist(data:any) {
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"wishlist/register";
    return this._http.post(URL, data, {headers: headers});
  }

  deleteWishlist(wishlist_id:any) {
    let headers = new HttpHeaders({'token': this._authService.token});
    let URL = URL_SERVICE+"wishlist/delete/"+wishlist_id;
    return this._http.delete(URL, {headers: headers});
  }


}
