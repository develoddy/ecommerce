import { Component, OnInit, OnDestroy } from '@angular/core';
import { Subscription } from 'rxjs';
import { WishlistManagerService } from '../../home/_services/product/wishlist-manager.service';
import { WishlistService } from '../../ecommerce-guest/_service/wishlist.service';
import { LocalizationService } from 'src/app/services/localization.service';

@Component({
  selector: 'app-wishlist',
  templateUrl: './wishlist.component.html',
  styleUrls: [
    './wishlist.component.css',
    './styles/wishlist-layout.css',
    './styles/wishlist-products.css',
    './styles/wishlist-states.css',
    './styles/wishlist-responsive.css'
  ]
})
export class WishlistComponent implements OnInit, OnDestroy {

  listWishlists: any[] = [];
  loading = true;
  loadError = false;
  operationError = false;
  removingProductId: string | null = null;

  locale = '';
  country = '';

  private subscriptions = new Subscription();

  constructor(
    public wishlistManagerService: WishlistManagerService,
    private wishlistService: WishlistService,
    private localizationService: LocalizationService
  ) {
    this.country = this.localizationService.country;
    this.locale = this.localizationService.locale;
  }

  ngOnInit(): void {
    this.subscriptions.add(
      this.wishlistService.currenteDataWishlist$.subscribe(items => {
        this.listWishlists = items;
      })
    );

    this.subscriptions.add(
      this.wishlistManagerService.hydrationState$.subscribe(state => {
        this.loading = state === 'loading';
        this.loadError = state === 'error';
      })
    );

    this.loadWishlist();
  }

  loadWishlist(): void {
    this.subscriptions.add(
      this.wishlistManagerService.hydrateWishlist().subscribe()
    );
  }

  getPrice(product: any): number | null {
    const value = product?.final_price ??
      product?.price_eur ??
      product?.price ??
      product?.price_usd;

    if (value == null || value === '') return null;

    const price = Number(value);
    return Number.isFinite(price) && price >= 0 ? price : null;
  }

  getOriginalPrice(product: any): number | null {
    const current = this.getPrice(product);
    const original = Number(product?.original_price);

    return current !== null &&
      Number.isFinite(original) &&
      original > current ? original : null;
  }

  trackByProduct(index: number, item: any): any {
    return item?.product?._id ?? index;
  }

  removeWishlist(wishlist: any): void {
    const id = wishlist?.product?._id;

    if (id == null || this.removingProductId !== null) return;

    this.operationError = false;
    this.removingProductId = String(id);

    this.subscriptions.add(
      this.wishlistManagerService.removeFromWishlist(
        String(id)
      ).subscribe(result => {
        this.removingProductId = null;
        this.operationError = !result.success;
      })
    );
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
