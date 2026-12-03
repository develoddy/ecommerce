import { TranslateService } from '@ngx-translate/core';
import { AfterViewInit, Component, OnDestroy, OnInit, ViewChild, ElementRef, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { CartService } from '../_service/cart.service';
import { SubscriptionService } from 'src/app/services/subscription.service';
import { URL_FRONTEND } from 'src/app/config/config';
import { AuthService } from '../../auth-profile/_services/auth.service';
import { Subscription, combineLatest, finalize, switchMap, EMPTY } from 'rxjs';
import { EcommerceGuestService } from '../_service/ecommerce-guest.service';
import { WishlistService } from '../_service/wishlist.service';
import { SeoService } from 'src/app/services/seo.service';
import { LoaderService } from 'src/app/modules/home/_services/product/loader.service';
import { PriceCalculationService } from 'src/app/modules/home/_services/product/price-calculation.service';
import { DynamicRouterService } from 'src/app/services/dynamic-router.service';
import { AnalyticsService } from 'src/app/services/analytics.service';

declare var $: any;
declare function HOMEINITTEMPLATE([]): any;
declare function alertDanger(message: string): any;
declare function alertSuccess(message: string): any;

// ---------- Destruir desde main ----------
declare function cleanupHOMEINITTEMPLATE($: any): any;
declare function cleanupSliders($: any): any;
declare function collectionSlider4items($: any): any;

@Component({
  selector: 'app-list-carts',
  templateUrl: './list-carts.component.html',
  styleUrls: [
    './list-carts.component.css',
    './styles/cart-layout.css',
    './styles/cart-items.css',
    './styles/cart-summary.css',
    './styles/cart-coupon.css',
    './styles/cart-shipping.css',
    './styles/cart-recommendations.css',
    './styles/cart-empty.css',
    './styles/cart-responsive.css'
  ]
})
export class ListCartsComponent implements OnInit, AfterViewInit, OnDestroy {
  euro = "€";

  listCarts: any[] = [];
  totalCarts: number = 0;
  totalDiscount: number = 0;
  codeCupon: string | null = null;
  couponErrorMessage: string = '';
  showCouponError: boolean = false;
  loading: boolean = false;
  cartLoading = true;
  cartLoadError = false;

  recommendationsHasOverflow = false;
  recommendationsAtStart = true;
  recommendationsAtEnd = true;
  recommendationsIndicatorWidth = 100;
  recommendationsProgress = 0;
  recommendationsMaxScroll = 0;
  recommendationsScrollLeft = 0;

  private recommendationsElement?: HTMLElement;
  private recommendationsObserver?: ResizeObserver;
  private recommendationsFrame?: number;
  private cartUITimer?: ReturnType<typeof setTimeout>;

  @ViewChild('recommendationsTrack')
  set recommendationsTrackRef(ref: ElementRef<HTMLElement> | undefined) {
    this.cleanupRecommendationsObserver();

    this.recommendationsElement = ref?.nativeElement;

    if (!this.recommendationsElement) return;

    this.ngZone.runOutsideAngular(() => {
      if (typeof ResizeObserver !== 'undefined') {
        this.recommendationsObserver = new ResizeObserver(() => {
          this.scheduleRecommendationsUpdate();
        });

        this.recommendationsObserver.observe(this.recommendationsElement!);
      }

      this.scheduleRecommendationsUpdate();
    });
  }

  get locale(): string {
    return (this.translate.currentLang || this.translate.defaultLang || 'es')
      .toLowerCase()
      .split(/[-_]/)[0];
  }
  currentUser: any = null;
  slug: string | null = null;
  product_selected: any = null;
  related_products: any = [];
  interest_products :any= [];
  REVIEWS:any=null;
  SALE_FLASH:any = null;
  AVG_REVIEW:any=null;
  COUNT_REVIEW:any=null;
  exist_review:any=null;

  isMobile: boolean = false;
  isTablet: boolean = false;
  isDesktop: boolean = false;

  listWishlists: any = [];
  totalWishlist: number = 0;

  private subscriptions: Subscription = new Subscription(); // Mantener todas las subscripciones

  constructor(
    private translate: TranslateService,
    private ngZone: NgZone,
    private router: Router,
    public ecommerceGuestService: EcommerceGuestService,
    private cartService: CartService,
    private authService: AuthService,
    private subscriptionService: SubscriptionService,
    //private titleService: Title, // seo
    //private metaService: Meta,
    private seoService: SeoService,
    public _wishlistService: WishlistService,
    public loader: LoaderService,
    private priceCalculationService: PriceCalculationService,
    public dynamicRouter: DynamicRouterService,
    private analyticsService: AnalyticsService
  ) {}
  
  ngAfterViewInit(): void {}

  ngOnInit() {
   
    this.setupSEO();
    this.checkUserAuthenticationStatus();
    this.getCarts();
    this.checkDeviceType();
    this.subscribeToWishlistData();
   
  }

  private cancelCartUIInitialization(): void {
    if (this.cartUITimer !== undefined) {
      clearTimeout(this.cartUITimer);
      this.cartUITimer = undefined;
    }
  }

  private scheduleCartUIInitialization(): void {
    this.cancelCartUIInitialization();

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.ngZone.runOutsideAngular(() => {
      this.cartUITimer = setTimeout(() => {
        this.cartUITimer = undefined;

        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (this.cartLoading || this.cartLoadError) return;

        HOMEINITTEMPLATE($);
        collectionSlider4items($);
      }, 150);
    });
  }

  navigateToProduct(slug: string, discountId?: string) {
    // Guarda el estado para hacer scroll hacia arriba
    sessionStorage.setItem('scrollToTop', 'true');
    // Navega a la página del producto (SPA-friendly sin reload)
    this.dynamicRouter.navigateWithLocale(['shop', 'product', slug]);
  }

  private checkDeviceType() {
    const width = window.innerWidth;
    if (width <= 480) {
      this.isMobile = true;
      this.isTablet = false;
      this.isDesktop = false;
    } else if (width > 480 && width <= 768) {
      this.isMobile = false;
      this.isTablet = true;
      this.isDesktop = false;
    } else {
      this.isMobile = false;
      this.isTablet = false;
      this.isDesktop = true;
    }
  }

  private cartLoadRequest?: Subscription;
  private relatedProductsRequest?: Subscription;
  private observedCartSessionVersion?: number;

  private checkUserAuthenticationStatus(): void {
    this.subscriptions.add(
      combineLatest([
        this.authService.user,
        this.authService.userGuest
      ]).subscribe(([user, userGuest]) => {
        const sessionVersion =
          this.cartService.getCartSessionVersion();

        const previousVersion =
          this.observedCartSessionVersion;

        this.currentUser = user || userGuest;
        this.observedCartSessionVersion = sessionVersion;

        if (
          previousVersion !== undefined &&
          previousVersion !== sessionVersion
        ) {
          this.cartLoadRequest?.unsubscribe();
          this.relatedProductsRequest?.unsubscribe();
          this.cancelCartUIInitialization();

          this.codeCupon = '';
          this.showCouponError = false;
          this.couponErrorMessage = '';

          this.interest_products = [];
          this.related_products = [];

          this.sotoreCarts();
        }
      })
    );
  }

  private getCarts(): void {
    this.subscriptions.add(
      this.cartService.currenteDataCart$.subscribe((resp: any) => {
        this.listCarts = resp;

        this.showRelatedProducts();
        this.processCartPrices();
        this.updateTotalCarts();
      })
    );

    if (this.currentUser) {
      this.sotoreCarts();
    } else {
      this.cartLoading = false;
    }
  }

  retryCart(): void {
    this.cartLoading = true;
    this.cartLoadError = false;
    this.sotoreCarts();
  }

  private handleCartLoadError(error: any): void {
    console.error('Error loading cart:', error);
    this.cartLoadError = true;
    this.cartLoading = false;
  }

  updateCartPrices(): void {
    this.listCarts.forEach(cart => {
      const finalUnit = this.getFinalUnitPrice(cart);
      cart.finalUnitPrice = finalUnit;
      cart.finalSubtotal = +(finalUnit * cart.cantidad).toFixed(2);
    });

    // Actualiza totales
    this.totalCarts = this.listCarts.reduce((acc, cart) => acc + cart.finalSubtotal, 0);
    this.totalDiscount = this.getTotalDiscount();
  }

  /**
   * Procesa los precios de los items del carrito para calcular precios finales con descuento
   */
  private processCartPrices(): void {
    this.listCarts.forEach(cart => {
      const finalPrice = this.getFinalUnitPrice(cart);
      cart.finalUnitPrice = Number(finalPrice) || 0;
      cart.finalSubtotal = parseFloat((cart.finalUnitPrice * Number(cart.cantidad)).toFixed(2));
      cart.finalTotal = cart.finalSubtotal;

      // Actualiza subtotal y total usados en el template
    cart.subtotal = cart.finalSubtotal;
    cart.total = cart.finalTotal;
    });
  }

  /**
   * Obtiene el precio unitario final (con descuento si aplica)
   */
  getFinalUnitPrice(cart: any): number {
    const originalPrice = parseFloat(cart.variedad?.retail_price || cart.price_unitario || 0);

    // Si no hay descuento aplicado, retornar precio original
    if (!cart.type_discount || !cart.discount) {
      return originalPrice;
    }

    const discountValue = parseFloat(cart.discount);
    
    // Verificar que el descuento sea válido
    if (isNaN(discountValue) || discountValue <= 0) {
      return originalPrice;
    }

    let priceAfterDiscount: number;
    
    if (cart.type_discount === 1) { 
      // Descuento porcentual
      if (cart.code_cupon) {
        // CUPONES REALES - aplicar redondeo .95
        if (discountValue > 100) return originalPrice;
        priceAfterDiscount = originalPrice * (1 - discountValue / 100);
        priceAfterDiscount = Math.max(0, priceAfterDiscount);
        return this.priceCalculationService.formatPrice(priceAfterDiscount);
      } else if (cart.code_discount && !cart.code_cupon) {
        // FLASH SALE con descuento porcentual - usar el descuento como porcentaje
        if (discountValue > 100) return originalPrice;
        priceAfterDiscount = originalPrice * (1 - discountValue / 100);
        priceAfterDiscount = Math.max(0, priceAfterDiscount);
        return this.priceCalculationService.formatPrice(priceAfterDiscount);
      } else {
        // CAMPAIGN DISCOUNTS - cart.discount contiene el PRECIO FINAL, no el porcentaje
        // Para campaign discounts, el backend ya envía el precio final calculado
        if (discountValue > 0 && discountValue < originalPrice) {
          // Si discount parece ser un precio final válido, aplicar .95 rounding
          return this.priceCalculationService.formatPrice(discountValue);
        } else {
          // Si no, tratar como porcentaje (fallback) y aplicar .95 rounding
          if (discountValue > 100) return originalPrice;
          priceAfterDiscount = originalPrice * (1 - discountValue / 100);
          priceAfterDiscount = Math.max(0, priceAfterDiscount);
          return this.priceCalculationService.formatPrice(priceAfterDiscount);
        }
      }
    } else if (cart.type_discount === 2) {
      // Descuento de monto fijo - Aplicar redondeo .95
      priceAfterDiscount = Math.max(0, originalPrice - discountValue);
      return this.priceCalculationService.formatPrice(priceAfterDiscount);
    } else {
      // Tipo de descuento no reconocido
      return originalPrice;
    }
  }



  /**
   * Verifica si un item del carrito tiene descuento aplicado
   */
  hasCartItemDiscount(cart: any): boolean {
    if (!cart || !cart.discount || !cart.type_discount) return false;
    
    const discountValue = parseFloat(cart.discount);
    if (isNaN(discountValue) || discountValue <= 0) return false;
    
    // Cupones reales tienen código
    if (cart.code_cupon) return true;
    
    // Flash Sales tienen code_discount sin code_cupon
    if (cart.code_discount && !cart.code_cupon) return true;
    
    // Para campaign discounts, verificar si hay descuento real
    if (cart.type_discount === 1) {
      const originalPrice = parseFloat(cart.variedad?.retail_price || cart.price_unitario || 0);
      return discountValue > 0 && discountValue < originalPrice;
    }
    
    return cart.type_discount === 2 && discountValue > 0;
  }

  /**
   * Obtiene el precio original antes del descuento
   */
  getOriginalUnitPrice(cart: any): number {
    return parseFloat(cart.variedad?.retail_price || cart.price_unitario || 0);
  }

  /**
   * Obtiene el tipo de descuento aplicado al producto en el carrito
   * @param cart Item del carrito
   * @returns Tipo de descuento como string
   */
  getDiscountType(cart: any): string {
    if (!cart || !this.hasCartItemDiscount(cart)) return '';
    
    // PRIORIDAD 1: Cupón - siempre tiene prioridad sobre cualquier otro descuento
    if (cart.code_cupon) {
      return this.translate.instant('cart.messages.coupon_label', {code: cart.code_cupon});
    }
    
    // PRIORIDAD 2: Usar type_campaign validado en backend (ÚNICA FUENTE DE VERDAD)
    // type_campaign: 1=Campaign Discount, 2=Flash Sale, 3=Cupón
    if (cart.type_campaign === 3) {
      return this.translate.instant('cart.messages.coupon_label', {code: cart.code_cupon || ''});
    } else if (cart.type_campaign === 2 || cart.type_campaign === 1) {
      const prefix = cart.type_campaign === 2 ? 'flash' : 'campaign';
      const percent = Number(cart.discount);

      const isPercentage = Number(cart.type_discount) === 1
        && Number.isFinite(percent)
        && percent > 0
        && percent <= 100;

      const key = isPercentage
        ? prefix + '_percent_label'
        : prefix + '_label';

      return this.translate.instant('cart.messages.' + key, { percent });
    }
    
    // ⚠️ FALLBACK ELIMINADO - code_discount por sí solo NO define el tipo
    // El type_campaign debe venir del backend. Si no viene, no hay badge.
    return '';
  }

  /**
   * Obtiene las partes del precio (entero y decimal) usando el servicio
   */
  // getPriceParts(price: number) {
  //   if (!this.priceCalculationService) {
  //     return { integer: '0', decimals: '00', total: '0.00' };
  //   }
  //   return this.priceCalculationService.getPriceParts(price);
  // }

  getPriceParts(price: any) {
    const numPrice = Number(price);
    if (isNaN(numPrice)) {
      return { integer: '0', decimals: '00', total: '0.00' };
    }
    return this.priceCalculationService.getPriceParts(numPrice);
  }

  /**
   * Verifica si hay algún producto en el carrito con descuento (para usar en template)
   */
  hasAnyCartDiscount(): boolean {
    return this.listCarts.some(cart => this.hasCartItemDiscount(cart));
  }

  /**
   * Cuenta cuántos productos tienen descuento aplicado (para usar en template)
   */
  getDiscountedItemsCount(): number {
    return this.listCarts.filter(cart => this.hasCartItemDiscount(cart)).length;
  }

  /**
   * Calcula el subtotal original (sin descuentos) de todos los productos
   */
  getOriginalSubtotal(): number {
    if (!this.listCarts || this.listCarts.length === 0) {
      return 0;
    }
    return this.listCarts.reduce((total: number, cart: any) => {
      const originalPrice = this.getOriginalUnitPrice(cart);
      return total + (originalPrice * cart.cantidad);
    }, 0);
  }

  /**
   * Calcula el total de descuento aplicado
   */
  getTotalDiscount(): number {
    if (!this.listCarts || this.listCarts.length === 0) {
      //console.log("🛒 getTotalDiscount: Carrito vacío");
      return 0;
    }
    return this.listCarts.reduce((total: number, cart: any) => {
      const originalPrice = this.getOriginalUnitPrice(cart);
      const finalPrice = this.getFinalUnitPrice(cart);
      const discountPerItem = Math.max(0, originalPrice - finalPrice);
      return total + (discountPerItem * cart.cantidad);
    }, 0);
  }

  getFormattedPrice(price: any) {
    if (typeof price === 'string') {
      price = parseFloat(price); // Convertir a número
    }
  
    if (isNaN(price)) {
      return { integerPart: "0", decimalPart: "00" }; // Manejo de error si el valor no es válido
    }
    
    const formatted = price.toFixed(2).split('.'); // Asegura siempre dos decimales
    return {
      integerPart: formatted[0], // Parte entera
      decimalPart: formatted[1]  // Parte decimal
    };
  }

  getDiscount() {
    let discount = 0;
    if ( this.SALE_FLASH ) {
      if (this.SALE_FLASH.type_discount == 1) {
        const price = this.product_selected.price_eur || this.product_selected.price || this.product_selected.price_usd;
        return (this.SALE_FLASH.discount*price*0.01).toFixed(2);
      } else {
        return this.SALE_FLASH.discount;
      }
    }
    return discount;
  }

/**
 * Obtiene la imagen correcta de la variedad (preview > default) o fallback al producto
 */
  getVarietyImage(cart: any): string {
    if (!cart.variedad?.files) return cart.product.imagen;

    // Buscamos primero la imagen tipo 'preview'
    const preview = cart.variedad.files.find((f:any) => f.type === 'preview');
    if (preview && preview.preview_url) return preview.preview_url;

    // Luego buscamos 'default'
    const def = cart.variedad.files.find((f:any) => f.type === 'default');
    if (def && def.preview_url) return def.preview_url;

    // Fallback al producto base
    return cart.product.imagen;
  }


  public sotoreCarts() {
    this.cartLoadRequest?.unsubscribe();
    this.cancelCartUIInitialization();

    this.cartLoadError = false;

    if (!this.currentUser) {
      this.cartLoading = false;
      return;
    }

    this.cartLoading = true;

    this.cartService.resetCart();

    if (!this.currentUser.email) {
      this.listCartsLocalStorage();
    } else {
      this.listCartsDatabase();
    }
  }

  private listCartsDatabase(): void {
    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.cartLoadRequest?.unsubscribe();

    this.cartLoadRequest =
      this.cartService.listCarts(this.currentUser._id).subscribe({
        next: (resp: any) => {
          if (!this.cartService.isCurrentCartSession(sessionVersion)) {
            return;
          }

          if (!Array.isArray(resp?.carts)) {
            this.handleCartLoadError(
              new Error('Invalid cart response')
            );
            return;
          }

          resp.carts.forEach((cart: any) => {
            this.cartService.changeCart(cart);
          });
          this.trackViewCart(resp.carts);
          this.cartLoadError = false;
          this.cartLoading = false;
          this.scheduleCartUIInitialization();
        },
        error: (error) => {
          if (!this.cartService.isCurrentCartSession(sessionVersion)) {
            return;
          }

          this.handleCartLoadError(error);
        }
      });

    this.subscriptions.add(this.cartLoadRequest);
  }

  private listCartsLocalStorage(): void {
    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.cartLoadRequest?.unsubscribe();

    this.cartLoadRequest =
      this.cartService.listCartsCache("guest").subscribe({
        next: (resp: any) => {
          if (!this.cartService.isCurrentCartSession(sessionVersion)) {
            return;
          }

          if (!Array.isArray(resp?.carts)) {
            this.handleCartLoadError(
              new Error('Invalid cart response')
            );
            return;
          }

          resp.carts.forEach((cart: any) => {
            this.cartService.changeCart(cart);
          });
          this.trackViewCart(resp.carts);
          this.cartLoadError = false;
          this.cartLoading = false;
          this.scheduleCartUIInitialization();
        },
        error: (error) => {
          if (!this.cartService.isCurrentCartSession(sessionVersion)) {
            return;
          }

          this.handleCartLoadError(error);
        }
      });

    this.subscriptions.add(this.cartLoadRequest);
  }

  /**
   * Dispara GA4 view_cart una sola vez con los items reales de la respuesta del backend
   */
  private trackViewCart(carts: any[]): void {
    if (!carts || carts.length === 0) {
      return;
    }

    const items = carts.map((cart: any) => ({
      item_id: cart.product._id,
      item_name: cart.product.title || cart.product.name,
      item_category: cart.product.categorie?.title,
      price: this.getFinalUnitPrice(cart),
      quantity: cart.cantidad
    }));

    const value = parseFloat(
      carts.reduce((sum: number, cart: any) => sum + (this.getFinalUnitPrice(cart) * cart.cantidad), 0).toFixed(2)
    );

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.analyticsService.whenReady().then(() => {
      if (!this.cartService.isCurrentCartSession(sessionVersion)) {
        return;
      }

      if (this.subscriptions.closed) {
        return;
      }

      this.analyticsService.trackViewCart(value, items);
    });
  }

  private showRelatedProducts() {
    this.relatedProductsRequest?.unsubscribe();

    if (this.listCarts.length === 0) return;

    const firstProductSlug =
      this.listCarts[0]?.product?.slug;

    if (!firstProductSlug) return;

    this.slug = firstProductSlug;

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.relatedProductsRequest =
      this.ecommerceGuestService
        .showLandingProduct(firstProductSlug)
        .subscribe((resp: any) => {
          if (!this.cartService.isCurrentCartSession(sessionVersion)) {
            return;
          }

          if (this.listCarts[0]?.product?.slug !== firstProductSlug) {
            return;
          }

          this.handleProductResponse(resp);
          this.processCartPrices();
          this.updateTotalCarts();
        });

    this.subscriptions.add(this.relatedProductsRequest);
  }


  // CX-03.02.07 - Cart recommendations
  get cartRecommendations(): any[] {
    const excluded = new Set(
      this.listCarts.map(cart => cart.product?.slug)
    );

    const products = [
      ...(Array.isArray(this.interest_products) ? this.interest_products : []),
      ...(Array.isArray(this.related_products) ? this.related_products : [])
    ];

    const result: any[] = [];

    for (const product of products) {
      if (!product?.slug || excluded.has(product.slug)) {
        continue;
      }

      excluded.add(product.slug);
      result.push(product);

      if (result.length === 6) {
        break;
      }
    }

    return result;
  }

  // Native recommendations scroll indicator.
  onRecommendationsScroll(): void {
    this.scheduleRecommendationsUpdate();
  }

  private scheduleRecommendationsUpdate(): void {
    if (this.recommendationsFrame !== undefined) return;

    this.ngZone.runOutsideAngular(() => {
      this.recommendationsFrame = requestAnimationFrame(() => {
        this.recommendationsFrame = undefined;

        const track = this.recommendationsElement;
        if (!track) return;

        const maxScroll = Math.max(
          0, track.scrollWidth - track.clientWidth
        );

        const scrollLeft = Math.max(
          0, Math.min(track.scrollLeft, maxScroll)
        );

        this.ngZone.run(() => {
          this.recommendationsHasOverflow = maxScroll > 1;
          this.recommendationsAtStart = scrollLeft <= 1;
          this.recommendationsAtEnd = this.isRecommendationsEnd(track);
          this.recommendationsIndicatorWidth =
            this.getRecommendationIndicatorWidth(track);
          this.recommendationsProgress =
            this.getRecommendationProgress(track);
          this.recommendationsMaxScroll = maxScroll;
          this.recommendationsScrollLeft = scrollLeft;
        });
      });
    });
  }

  private cleanupRecommendationsObserver(): void {
    this.recommendationsObserver?.disconnect();
    this.recommendationsObserver = undefined;

    if (this.recommendationsFrame !== undefined) {
      cancelAnimationFrame(this.recommendationsFrame);
      this.recommendationsFrame = undefined;
    }

    this.recommendationsElement = undefined;
  }

  getRecommendationIndicatorWidth(track: HTMLElement): number {
    if (!track.scrollWidth) return 100;

    return Math.min(
      100,
      (track.clientWidth / track.scrollWidth) * 100
    );
  }

  getRecommendationProgress(track: HTMLElement): number {
    if (!track.scrollWidth) return 0;

    const maxScroll = Math.max(
      0,
      track.scrollWidth - track.clientWidth
    );

    const position = Math.max(
      0,
      Math.min(track.scrollLeft, maxScroll)
    );

    return (position / track.scrollWidth) * 100;
  }

  scrollRecommendations(track: HTMLElement, direction: number): void {
    const card = track.firstElementChild as HTMLElement | null;

    if (!card) return;

    const gap = parseFloat(window.getComputedStyle(track).columnGap) || 0;
    const distance = card.getBoundingClientRect().width + gap;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    track.scrollBy({
      left: direction * distance,
      behavior: reducedMotion ? 'auto' : 'smooth'
    });
  }

  isRecommendationsEnd(track: HTMLElement): boolean {
    return track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  }

  setRecommendationsScroll(track: HTMLElement, event: Event): void {
    const input = event.target as HTMLInputElement;
    track.scrollLeft = Number(input.value);
  }

  trackRecommendation(index: number, product: any): string {
    return product.slug;
  }

  getRecommendationPrice(product: any): number {
    return this.priceCalculationService.calculateFinalPrice(
      product,
      this.SALE_FLASH
    );
  }

  hasRecommendationDiscount(product: any): boolean {
    return this.priceCalculationService.hasDiscount(
      product.price_usd,
      this.getRecommendationPrice(product)
    );
  }

  openRecommendation(event: MouseEvent, product: any): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    this.navigateToProduct(product.slug, product.campaing_discount?.id);
  }

  private handleProductResponse(resp: any): void {
    this.product_selected = resp.product;
    this.related_products = resp.related_products;
    this.interest_products = resp.interest_products;
    this.SALE_FLASH = resp.SALE_FLASH;
    this.REVIEWS = resp.REVIEWS;
    this.AVG_REVIEW = resp.AVG_REVIEW;
    this.COUNT_REVIEW = resp.COUNT_REVIEW;
  }

  goToCheckout(): void {
    this.subscriptionService.setShowSubscriptionSection(false);
    this.dynamicRouter.navigateWithLocale(['account', 'checkout', 'resumen'], { queryParams: { initialized: true, from: 'step2' } });
  }

  updateTotalCarts(): void {
    this.totalCarts = this.listCarts.reduce((sum: number, item: any) => {
      // Usar el precio final unitario (con descuento si aplica)
      const finalUnitPrice = item.finalUnitPrice || this.getFinalUnitPrice(item);
      return sum + (finalUnitPrice * item.cantidad);
    }, 0);
    this.totalCarts = parseFloat(this.totalCarts.toFixed(2));
    
    // console.log('🛒 Total del carrito actualizado:', {
    //   totalItems: this.listCarts.length,
    //   totalPrice: this.totalCarts,
    //   itemsWithDiscount: this.listCarts.filter(item => this.hasCartItemDiscount(item)).length
    // });
  }

  inc(cart: any): void {
    this.changeQuantity(cart, true);
  }
  
  dec(cart: any): void {
    this.changeQuantity(cart, false);
  }

  // changeQuantity(cart: any, increment: boolean): void {
  //   const quantityChange = increment ? 1 : -1;

  //   let newQty = Number(cart.cantidad) + quantityChange; //const newQty = parseInt(cart.cantidad, 10) + quantityChange;

  //   if (newQty < 1) {
  //     alertDanger("Debes tener al menos un producto en el carrito");
  //     return;
  //   }

  //   cart.cantidad = newQty; //cart.cantidad += quantityChange;
  //   cart.subtotal = parseFloat((cart.price_unitario * cart.cantidad).toFixed(2));
  //   cart.total = parseFloat((cart.price_unitario * cart.cantidad).toFixed(2));

  //   const cartData = {
  //     _id: cart._id,
  //     cantidad: cart.cantidad,
  //     subtotal: cart.subtotal,
  //     total: cart.total,
  //     variedad: cart.variedad ? cart.variedad.id : null,
  //     product: cart.product._id,
  //   };

  //   if(this.currentUser && !this.currentUser.email) { //if(this.currentUser.user_guest) {
  //     this.updateGuestCart(cartData);
  //   } else {
  //     this.updateUserCart(cartData);
  //   }
  // } 

  isCartItemPending(cart: any): boolean {
    return this.cartService.isCartItemPending(cart._id);
  }

  changeQuantity(cart: any, increment: boolean): void {
    if (this.isCartItemPending(cart)) return;

    const newQty = Number(cart.cantidad) + (increment ? 1 : -1);

    if (newQty < 1) {
      alertDanger(this.translate.instant('cart.messages.minimum'));
      return;
    }

    this.updateCartItem(cart, newQty);
  }

  validateCartQuantity(cart: any, value: string): void {
    if (this.isCartItemPending(cart)) return;

    let newQty = Number(value);

    if (!Number.isSafeInteger(newQty) || newQty < 1) {
      newQty = 1;
      alertDanger(this.translate.instant('cart.messages.minimum'));
    }

    if (newQty === Number(cart.cantidad)) return;

    this.updateCartItem(cart, newQty);
  }

  private updateCartItem(cart: any, newQty: number): void {
    if (!this.currentUser) return;
    if (!Number.isSafeInteger(newQty) || newQty < 1) return;

    const cartId = cart._id;

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    if (!this.cartService.beginCartItemOperation(cartId)) return;

    const finalUnitPrice = this.getFinalUnitPrice(cart);
    const total = parseFloat((finalUnitPrice * newQty).toFixed(2));

    const cartData = {
      _id: cartId,
      cantidad: newQty,
      subtotal: total,
      total: total,
      variedad: cart.variedad ? cart.variedad.id : null,
      product: cart.product._id,
    };

    const request$ = !this.currentUser.email
      ? this.cartService.updateCartCache(cartData)
      : this.cartService.updateCart(cartData);

    request$.pipe(
      finalize(() => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        this.cartService.endCartItemOperation(cartId);
      })
    ).subscribe({
      next: (resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (resp.message === 403) {
          alertDanger(resp.message_text);
          return;
        }

        const currentCart = this.cartService.cart.getValue()
          .find(item => String(item._id) === String(cartId));

        if (!currentCart) return;

        this.cartService.changeCart({
          ...currentCart,
          cantidad: newQty,
          subtotal: total,
          total: total,
          finalUnitPrice: finalUnitPrice,
          finalSubtotal: total,
          finalTotal: total
        });

        alertSuccess(resp.message_text);
        this.updateTotalCarts();
      },
      error: (error: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        console.error('Error updating cart quantity:', error);

        alertDanger(
          this.translate.currentLang === 'es'
            ? 'No hemos podido actualizar la cantidad.'
            : 'We could not update the quantity.'
        );
      }
    });
  }

  isCartItemRemoving(cart: any): boolean {
    return this.cartService.isCartItemRemoving(cart._id);
  }

  isCartItemUpdatingQuantity(cart: any): boolean {
    return this.cartService.isCartItemUpdatingQuantity(cart._id);
  }

  public storeRemoveCart(cart: any): void {
    if (!this.currentUser) return;

    const cartId = cart._id;

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    if (!this.cartService.beginCartItemOperation(cartId, 'remove')) return;

    const request$ = !this.currentUser.email
      ? this.cartService.deleteCartCache(cartId)
      : this.cartService.deleteCart(cartId);

    request$.pipe(
      finalize(() => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        this.cartService.endCartItemOperation(cartId);
      })
    ).subscribe({
      next: (resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (resp?.message === 403) {
          alertDanger(resp.message_text);
          return;
        }

        this.cartService.removeItemCart(cart);
        this.updateTotalCarts();
      },
      error: (error: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        console.error('Error removing cart item:', error);

        alertDanger(
          this.locale === 'es'
            ? 'No hemos podido eliminar el producto.'
            : 'We could not remove the product.'
        );
      }
    });
  }

  storeClearCart(): void {
    if (this.isCheckoutBlocked()) {
      return;
    }

    if (this.currentUser && !this.currentUser.email) {
      this.clearCartsCache();  // Limpiar carrito para invitados
    } else if (this.currentUser && this.currentUser._id) {
      this.clearCartsDatabase();  // Limpiar carrito para usuarios autenticados
    } else {
      console.error("Error: No se pudo determinar el estado del usuario.");
    }
  }
  
  clearCartsCache(): void {
    if (this.isCheckoutBlocked()) {
      return;
    }

    const isGuest = "Guest";  // O alguna otra lógica para obtener el identificador de invitados
    this.cartService.deleteAllCartCache(isGuest).subscribe((resp: any) => {
      this.listCarts = [];  // Limpiar la lista de artículos localmente
      this.updateTotalCarts();  // Actualizar el total de artículos
    }, (error: any) => {
      console.error("Error al vaciar el carrito de invitado:", error);
    });
  }

  clearCartsDatabase(): void {
    if (this.isCheckoutBlocked()) {
      return;
    }

    if (!this.currentUser || !this.currentUser._id) {
      console.error("Error: Intentando acceder a la base de datos sin un usuario autenticado.");
      return;
    }
  
    this.cartService.deleteAllCart(this.currentUser._id).subscribe((resp: any) => {
      console.log('Carrito eliminado desde la base de datos:', resp);
      this.sotoreCarts(); // Actualizar el carrito después de eliminarlo
    }, (error: any) => {
      console.error('Error al eliminar el carrito desde la base de datos:', error);
    });
  }

  /**
   * Verifica si hay un cupón ya aplicado en el carrito
   */
  hasActiveCoupon(): boolean {
    return this.listCarts.some(cart => cart.code_cupon && cart.code_cupon.trim() !== '');
  }

  /**
   * Obtiene el código del cupón actualmente aplicado
   */
  getActiveCouponCode(): string | null {
    const cartWithCoupon = this.listCarts.find(cart => cart.code_cupon && cart.code_cupon.trim() !== '');
    return cartWithCoupon ? cartWithCoupon.code_cupon : null;
  }

  /**
   * Verifica si el cupón que se intenta aplicar ya está activo
   */
  isSameCouponAlreadyApplied(newCouponCode: string): boolean {
    if (!newCouponCode || newCouponCode.trim() === '') return false;
    
    const activeCoupon = this.getActiveCouponCode();
    return activeCoupon !== null && activeCoupon.toLowerCase() === newCouponCode.toLowerCase();
  }

  /**
   * Verifica si hay productos elegibles para aplicar cupón (SIN campaign discount)
   */
  hasProductsEligibleForCoupon(): boolean {
    const eligibleProducts = this.listCarts.filter(cart => {
      // Un producto es elegible si NO tiene campaign discount
      return !this.hasCartItemDiscount(cart) || cart.code_cupon; // O ya tiene cupón aplicado
    });
    return eligibleProducts.length > 0;
  }

  /**
   * Obtiene la cantidad de productos elegibles para cupón
   */
  getEligibleProductsCount(): number {
    return this.listCarts.filter(cart => {
      return !this.hasCartItemDiscount(cart) || cart.code_cupon;
    }).length;
  }

  /**
   * Obtiene la cantidad de productos con campaign discount (no elegibles para cupón)
   */
  getCampaignDiscountProductsCount(): number {
    return this.listCarts.filter(cart => {
      return this.hasCartItemDiscount(cart) && !cart.code_cupon;
    }).length;
  }

  /**
   * Verifica si hay productos en el carrito que ya tienen descuento de campaña
   * (productos con discount pero sin code_cupon)
   */
  hasProductsWithCampaignDiscount(): boolean {
    const productsWithCampaign = this.listCarts.filter(cart => {
      // DEBUG: Log cada producto para entender qué está pasando
      // console.log('🔍 Checking cart item for campaign discount:', {
      //   product: cart.product?.title,
      //   discount: cart.discount,
      //   code_cupon: cart.code_cupon,
      //   type_discount: cart.type_discount,
      //   originalPrice: cart.variedad?.retail_price || cart.price_unitario
      // });

      // 1. Si no tiene discount o es 0, definitivamente NO es campaign discount
      if (!cart.discount || parseFloat(cart.discount) <= 0) {
        //console.log('❌ No discount found, not campaign discount');
        return false;
      }

      // 2. Si tiene cupón, NO es campaign discount
      if (cart.code_cupon) {
        //console.log('❌ Has coupon code, not campaign discount');
        return false;
      }

      // 3. Si no tiene type_discount, probablemente tampoco es campaign discount
      if (!cart.type_discount) {
        //console.log('❌ No type_discount, not campaign discount');
        return false;
      }

      const discountValue = parseFloat(cart.discount);
      const originalPrice = parseFloat(cart.variedad?.retail_price || cart.price_unitario || 0);
      
      // 4. Para ser campaign discount, el discount debe ser menor que el precio original
      // (indica que es un precio final con descuento, no un porcentaje)
      if (discountValue >= originalPrice) {
        //console.log('❌ Discount >= original price, likely not campaign discount');
        return false;
      }

      // 5. Usar la misma lógica que hasCartItemDiscount() para campaign detection
      const hasDiscount = this.hasCartItemDiscount(cart);
      //console.log(hasDiscount ? '✅ HAS CAMPAIGN DISCOUNT' : '❌ No campaign discount detected');
      
      return hasDiscount;
    });

    //console.log('🎯 Products with campaign discount found:', productsWithCampaign.length);
    return productsWithCampaign.length > 0;
  }
  
  isCouponApplying(): boolean {
    return this.cartService.isCouponApplying();
  }

  isCouponRemoving(): boolean {
    return this.cartService.isCouponRemoving();
  }

  isCouponOperationBlocked(): boolean {
    return this.cartService.isCartSynchronizationBlocked() ||
      this.cartService.isCartOperationPending() ||
      this.cartService.hasPendingCartItems();
  }

  isCartSynchronizationBlocked(): boolean {
    return this.cartService.isCartSynchronizationBlocked();
  }

  isCheckoutBlocked(): boolean {
    return this.isCouponOperationBlocked();
  }

  isCartRecovering(): boolean {
    return this.cartService.isCartRecovering();
  }

  recoverCartSynchronization(): void {
    const userId = this.currentUser?._id;

    if (!userId || this.isGuestUser()) {
      return;
    }

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    if (!this.cartService.beginCartRecovery()) {
      return;
    }

    const request = this.cartService.listCarts(userId).pipe(
      finalize(() => {
        if (this.cartService.isCurrentCartSession(sessionVersion)) {
          this.cartService.failCartRecovery();
        }
      })
    ).subscribe({
      next: (resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) {
          return;
        }

        if (!Array.isArray(resp?.carts)) {
          alertDanger(this.locale === 'es'
            ? 'No se pudo actualizar el carrito.'
            : 'Could not refresh the cart.');
          return;
        }

        this.cartService.completeCartRecovery(resp.carts);

        this.codeCupon = '';
        this.showCouponError = false;
        this.couponErrorMessage = '';

        alertSuccess(this.locale === 'es'
          ? 'Carrito actualizado correctamente.'
          : 'Cart updated successfully.');
      },
      error: (error) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        console.error('Cart synchronization failed', error);

        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) {
          return;
        }

        alertDanger(this.locale === 'es'
          ? 'No se pudo actualizar el carrito. Inténtalo de nuevo.'
          : 'Could not refresh the cart. Please try again.');
      }
    });

    this.subscriptions.add(request);
  }

  applyCupon(): void {
    if (!this.currentUser?._id || this.isGuestUser()) {
      return;
    }

    if (
      this.cartService.isCartOperationPending() ||
      this.cartService.hasPendingCartItems()
    ) {
      return;
    }

    // Validar que se haya ingresado un código
    if (!this.codeCupon || this.codeCupon.trim() === '') {
      alertDanger(this.translate.instant('cart.messages.code_required'));
      return;
    }

    // Normalizar cupón a mayúsculas para consistencia en mensajes
    const normalizedCoupon = this.codeCupon.toUpperCase();

    // Validar si el mismo cupón ya está aplicado
    if (this.isSameCouponAlreadyApplied(this.codeCupon)) {
      alertDanger(this.translate.instant('cart.messages.already_applied', {code: normalizedCoupon}));
      return;
    }

    // Validar si hay otro cupón aplicado
    if (this.hasActiveCoupon()) {
      const activeCoupon = this.getActiveCouponCode();
      alertDanger(this.translate.instant('cart.messages.another_applied', {code: activeCoupon?.toUpperCase()}));
      return;
    }

    // NUEVA LÓGICA SELECTIVA: Validar que haya al menos productos elegibles para cupón
    if (!this.hasProductsEligibleForCoupon()) {
      alertDanger(this.translate.instant('cart.coupon.all_discounted'));
      return;
    }

    // 🔍 CAPTURAR ESTADO DEL CARRITO ANTES DE APLICAR CUPÓN
    const cartStateBeforeCoupon = this.listCarts.map(cart => ({
      id: cart._id,
      productId: cart.product._id,
      discount: cart.discount,
      code_cupon: cart.code_cupon,
      finalPrice: this.getFinalUnitPrice(cart)
    }));

    // Información para el usuario sobre aplicación selectiva
    const eligibleCount = this.getEligibleProductsCount();
    const campaignCount = this.getCampaignDiscountProductsCount();
    
    if (campaignCount > 0 && eligibleCount > 0) {
      // Caso mixto: algunos productos con campaign discount, otros elegibles
      console.log(`ℹ️ Aplicación selectiva: ${eligibleCount} productos elegibles, ${campaignCount} con descuentos previos`);
    }

    const data = {
      code: this.codeCupon,
      user_id: this.currentUser._id,
    };

    const submittedCode = this.codeCupon;
    const userId = this.currentUser._id;

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    if (!this.cartService.beginCartOperation('applyCoupon')) {
      return;
    }

    this.showCouponError = false;
    this.couponErrorMessage = '';

    let mutationAccepted = false;
    let transactionResolved = false;

    const request = this.cartService.apllyCupon(data).pipe(
      switchMap((resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return EMPTY;
        }

        if (resp?.message === 403) {
          transactionResolved = true;
          this.showCouponErrorMessage(resp.message_text);
          return EMPTY;
        }

        if (!resp) {
          throw new Error('Invalid coupon response');
        }

        mutationAccepted = true;
        return this.cartService.listCarts(userId);
      }),
      finalize(() => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (
          !transactionResolved &&
          this.currentUser?._id === userId &&
          !this.isGuestUser()
        ) {
          this.cartService.markCartOutOfSync();
        }

        this.cartService.endCartOperation();
      })
    ).subscribe({
      next: (reloadResp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) {
          return;
        }

        if (!Array.isArray(reloadResp?.carts)) {
          this.cartService.markCartOutOfSync();
          alertDanger(this.locale === 'es'
            ? 'No se pudo actualizar el carrito. Recarga la página.'
            : 'Could not refresh the cart. Reload the page.');
          return;
        }

        this.cartService.replaceCart(reloadResp.carts);
        transactionResolved = true;

        const productsWithNewCoupon = reloadResp.carts.filter(
          (cart: any) => {
            const beforeCart = cartStateBeforeCoupon.find(
              before => before.id === cart._id
            );

            return cart.code_cupon &&
              cart.code_cupon.toLowerCase() ===
                submittedCode.toLowerCase() &&
              (!beforeCart?.code_cupon ||
                beforeCart.code_cupon.toLowerCase() !==
                  submittedCode.toLowerCase());
          }
        );

        if (productsWithNewCoupon.length === 0) {
          alertDanger(
            this.translate.instant('cart.messages.not_applicable')
          );
        } else {
          const messageKey = campaignCount > 0 && eligibleCount > 0
            ? 'cart.messages.applied_selective'
            : 'cart.messages.applied';

          alertSuccess(this.translate.instant(messageKey, {
            code: normalizedCoupon,
            count: productsWithNewCoupon.length
          }));
        }

        this.codeCupon = '';
      },
      error: (error) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        console.error('Coupon application failed', error);

        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) return;

        this.cartService.markCartOutOfSync();

        const message = mutationAccepted
          ? (this.locale === 'es'
              ? 'No se pudo actualizar el carrito. Recarga la página.'
              : 'Could not refresh the cart. Reload the page.')
          : (this.locale === 'es'
              ? 'No se pudo confirmar el cupón. Comprueba el carrito antes de reintentar.'
              : 'Could not confirm the coupon. Check the cart before retrying.');

        alertDanger(message);
      }
    });

    this.subscriptions.add(request);
  }

  /**
   * Método para mostrar mensaje de error temporal en el template
   */
  showCouponErrorMessage(message: string) {
    this.couponErrorMessage = message;
    this.showCouponError = true;
    
    // Ocultar el mensaje después de 4 segundos
    setTimeout(() => {
      this.showCouponError = false;
      this.couponErrorMessage = '';
    }, 6000);
  }

  /**
   * Remueve el cupón aplicado del carrito
   */
  removeCupon(): void {
    if (!this.currentUser?._id || this.isGuestUser()) {
      return;
    }

    if (
      this.cartService.isCartOperationPending() ||
      this.cartService.hasPendingCartItems()
    ) {
      return;
    }

    if (!this.hasActiveCoupon()) {
      alertDanger(
        this.translate.instant('cart.messages.no_coupon')
      );
      return;
    }

    const activeCoupon = this.getActiveCouponCode();
    const userId = this.currentUser._id;

    const data = {
      code: null,
      user_id: userId,
      action: 'remove'
    };

    const sessionVersion =
      this.cartService.getCartSessionVersion();

    if (!this.cartService.beginCartOperation('removeCoupon')) {
      return;
    }

    let mutationAccepted = false;
    let transactionResolved = false;

    const request = this.cartService.removeCupon(data).pipe(
      switchMap((resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return EMPTY;
        }

        if (resp?.message === 403) {
          transactionResolved = true;
          alertDanger(resp.message_text);
          return EMPTY;
        }

        if (!resp) {
          throw new Error('Invalid coupon removal response');
        }

        mutationAccepted = true;
        return this.cartService.listCarts(userId);
      }),
      finalize(() => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (
          !transactionResolved &&
          this.currentUser?._id === userId &&
          !this.isGuestUser()
        ) {
          this.cartService.markCartOutOfSync();
        }

        this.cartService.endCartOperation();
      })
    ).subscribe({
      next: (reloadResp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) {
          return;
        }

        if (!Array.isArray(reloadResp?.carts)) {
          this.cartService.markCartOutOfSync();
          alertDanger(this.locale === 'es'
            ? 'No se pudo actualizar el carrito. Recarga la página.'
            : 'Could not refresh the cart. Reload the page.');
          return;
        }

        this.cartService.replaceCart(reloadResp.carts);
        transactionResolved = true;

        const couponStillApplied = reloadResp.carts.some(
          (cart: any) => !!cart.code_cupon
        );

        if (couponStillApplied) {
          alertDanger(this.locale === 'es'
            ? 'No se ha podido retirar el cupón.'
            : 'The coupon could not be removed.');
          return;
        }

        this.codeCupon = '';

        alertSuccess(this.translate.instant(
          'cart.messages.removed',
          { code: activeCoupon }
        ));
      },
      error: (error) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }
        console.error('Coupon removal failed', error);

        if (
          this.currentUser?._id !== userId ||
          this.isGuestUser()
        ) return;

        this.cartService.markCartOutOfSync();

        const message = mutationAccepted
          ? (this.locale === 'es'
              ? 'No se pudo actualizar el carrito. Recarga la página.'
              : 'Could not refresh the cart. Reload the page.')
          : (this.locale === 'es'
              ? 'No se pudo confirmar la retirada del cupón. Comprueba el carrito antes de reintentar.'
              : 'Could not confirm coupon removal. Check the cart before retrying.');

        alertDanger(message);
      }
    });

    this.subscriptions.add(request);
  }


  private setupSEO(): void {
    this.seoService.updateSeo({
      title: 'Lista de carrito',
      description: 'Esta sección de carritos contiene camisetas para programadores',
      image: `${URL_FRONTEND.replace(/\/$/, '')}/assets/images/logo.38890900945d.png`
    });
  }

  /**
   * Verifica si el usuario actual es un guest (no registrado)
   */
  isGuestUser(): boolean {
    return this.currentUser && !this.currentUser.email;
  }

  private subscribeToWishlistData(): void {
    this.subscriptions.add(
      this._wishlistService.currenteDataWishlist$.subscribe((resp: any) => {
        this.listWishlists = resp;
        this.totalWishlist = this.listWishlists.reduce((sum:any, item:any) => sum + parseFloat(item.total), 0);
      })
    );
  }

  ngOnDestroy(): void {
    this.cartLoadRequest?.unsubscribe();
    this.relatedProductsRequest?.unsubscribe();
    this.cancelCartUIInitialization();
    this.cleanupRecommendationsObserver();
    // Desuscribir todas las suscripciones en el método OnDestroy
    if (this.subscriptions) {
      this.subscriptions.unsubscribe();
    } 
    cleanupSliders($);
    cleanupHOMEINITTEMPLATE($);
  }
}
