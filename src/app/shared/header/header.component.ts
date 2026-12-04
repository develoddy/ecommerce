import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, OnDestroy, EventEmitter, Output, ChangeDetectorRef, Renderer2, HostListener } from '@angular/core';
import { Router, ActivatedRoute, NavigationEnd } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { catchError, debounceTime, finalize, fromEvent, Observable, of, Subscription, tap } from 'rxjs';
import { filter } from 'rxjs/operators';
import { AuthService } from 'src/app/modules/auth-profile/_services/auth.service';
import { CartService } from 'src/app/modules/ecommerce-guest/_service/cart.service';
import { EcommerceGuestService } from 'src/app/modules/ecommerce-guest/_service/ecommerce-guest.service';
import { WishlistService } from 'src/app/modules/ecommerce-guest/_service/wishlist.service';
import { LanguageService } from 'src/app/services/language.service';
import { MinicartService } from 'src/app/services/minicartService.service';
import { SubscriptionService } from 'src/app/services/subscription.service';
import { combineLatest } from 'rxjs';
import { LocalizationService } from 'src/app/services/localization.service';
import { HeaderEventsService } from 'src/app/services/headerEvents.service';
import { HomeService } from 'src/app/modules/home/_services/home.service';
import { DynamicRouterService } from 'src/app/services/dynamic-router.service';
import { ProductUIService } from 'src/app/modules/home/_services/product/product-ui.service';
import { PriceCalculationService } from 'src/app/modules/home/_services/product/price-calculation.service';
import { SafeUrl } from '@angular/platform-browser';
import { LoaderService } from 'src/app/modules/home/_services/product/loader.service';
declare var $: any;
declare var $:any;
declare function HOMEINITTEMPLATE([]): any;
declare function productSlider5items($: any): any;

declare function pswp([]):any;
declare function productZoom([]):any;
declare function alertDanger([]): any;
declare function alertSuccess([]): any;

declare function cleanupHOMEINITTEMPLATE($: any): any;
declare function sliderRefresh($$: any): any;
declare function menuProductSlider($: any): any;

@Component({
  selector: 'app-header',
  templateUrl: './header.component.html',
  styleUrls: [
    './styles/header-layout.css',
    './styles/header-search.css',
    './styles/header-responsive.css',
    './styles/header-mobile-menu.css',
    './styles/minicart-layout.css',
    './styles/minicart-items.css',
    './styles/minicart-summary.css',
    './styles/minicart-responsive.css'
  ]
})
export class HeaderComponent implements OnInit, AfterViewInit, OnDestroy {

  @Output() forceLogin = new EventEmitter<void>();

  euro = "€";
  selectedLanguage: string = 'ES';
  
  // Usar configuración centralizada del servicio
  countries = this.localizationService.countries;
  languageOptions = this.localizationService.languageOptions;
  availableLocales: { code: string, name: string }[] = [];

  listCarts: any[] = [];

  minicartLoading = true;
  minicartLoadError = false;

  private minicartRequest?: Subscription;
  listWishlists: any = [];
  totalCarts: number = 0;
  totalWishlist: number = 0;
  search_product: string = "";
  selected_category: string = "0";
  products_search: any[] = [];
  categories: any[] = [];
  isMobile: boolean = false;
  isTablet: boolean = false;
  isDesktop: boolean = false;
  isMobileMenuOpen: boolean = false;
  source: any;
  locale: string = "";
  country: string = "";
  
  // Variables para controlar dropdowns
  isLanguageDropdownOpen: boolean = false;
  isCountryDropdownOpen: boolean = false;
  currentUser: any = null;
  width: number = 100; // valor por defecto
  height: number = 100; // valor por defecto
  ourProducts: any = [];
  hoodiesProducts: any = [];
  mugsProducts: any = [];
  capsProducts: any = [];
  FlashProductList: any = [];
  FlashSales: any = null;
  @ViewChild("filter") filter?: ElementRef;
  private subscriptions: Subscription = new Subscription();
  showSubscriptionSection: boolean = true;
  sanitizedUrl: SafeUrl = '';
  selectedColors: { [productId: string]: number } = {}; // Track selected color index for each product
  productImages: { [productId: string]: string } = {}; // Track current image for each product
  selectedSizes: { [productId: string]: string } = {}; // Track selected size for each product
  hoveredProduct: string | null = null; // Track which product is being hovered
  
  /**
   * 🆕 MODULE CHECKOUT CONTEXT
   * Guarda la clave del módulo cuando el usuario está en checkout de un módulo/servicio.
   * Esto permite que el logo del header redirija correctamente:
   * - Si viene de un módulo (e.g., /notion-templates): redirige al módulo
   * - Si es checkout normal de merch: redirige a la home del ecommerce
   * El valor se obtiene de sessionStorage (configurado en module-landing.component.ts)
   */
  moduleCheckoutKey: string | null = null;
  

  categorieOurProducts: any;
  categorieHoodies: any;
  categorieMugs: any;
  categorieCaps: any;

  //isFixed: boolean = true; // por defecto fixed

  constructor(
    private router: Router,
    private cartService: CartService,
    public authService: AuthService,
    private activatedRoute: ActivatedRoute,
    private wishlistService: WishlistService,
    private ecommerceGuestService: EcommerceGuestService,
    private minicartService: MinicartService,
    private subscriptionService: SubscriptionService,
    private localizationService: LocalizationService,
    private headerEventsService: HeaderEventsService,
    private cd: ChangeDetectorRef,
    public homeService: HomeService,
    private productUIService: ProductUIService,
    private priceCalculationService: PriceCalculationService,
    private renderer: Renderer2,
    private el: ElementRef,
    private dynamicRouter: DynamicRouterService,
    private translate: TranslateService
    // public loader: LoaderService,
  ) {
    // Inicializar valores desde el servicio en el constructor
    this.country = this.localizationService.country;
    this.locale = this.localizationService.locale;
    
    this.subscriptions.add(
      this.subscriptionService.showSubscriptionSection$.subscribe(value => {
        this.showSubscriptionSection = value;
      })
    );
  }

  ngOnInit() {
    // Subscribe to LocalizationService for reactive country/locale updates
    this.subscriptions.add(
      this.localizationService.country$.subscribe(country => {
        this.country = country;
        this.updateAvailableLocales();
      })
    );

    this.subscriptions.add(
      this.localizationService.locale$.subscribe(locale => {
        this.locale = locale;
      })
    );

    // Initialize available locales
    this.updateAvailableLocales();

    // ✅ Evaluar inmediatamente según la ruta actual
    // this.isFixed = this.router.url.includes('/home');
    // console.log('🔹 Ruta actual:', this.router.url, '| isFixed:', this.isFixed);

    // // ✅ Actualizar cuando cambie la ruta
    // this.subscriptions.add(
    //   this.router.events
    //     .pipe(filter(event => event instanceof NavigationEnd))
    //     .subscribe((event: any) => {
    //       this.isFixed = event.urlAfterRedirects.includes('/home');
    //       console.log('➡️ Navegaste a:', event.urlAfterRedirects, '| isFixed:', this.isFixed);
    //     })
    // );
     

    // this.router.events
    //   .pipe(filter(event => event instanceof NavigationEnd))
    //   .subscribe((event: any) => {
    //     const header = this.el.nativeElement.querySelector('.header');

    //     // ✅ Rutas donde SÍ quieres el header fijo
    //     const fixedRoutes = ['/home'];

    //     if (fixedRoutes.some(route => event.urlAfterRedirects.includes(route))) {
    //       // Quita el modo fijo
    //       this.renderer.removeClass(header, 'header.no-fixed-header');
          
    //     } else {
    //       // Activa modo fijo
    //       this.renderer.addClass(header, 'header.no-fixed-header');
    //     }
    //   });

    
    this.initializeHomeData();

    this.checkUserAuthenticationStatus();
      // Initial header visibility based on current route
      this.showSubscriptionSection = !this.router.url.includes('/checkout');
      
      // 🆕 Detectar contexto de módulo en checkout
      this.detectModuleCheckoutContext();
      
      // 🔥 LISTENER GLOBAL: Restaurar megamenu después de navegación
      this.subscriptions.add(
        this.router.events.pipe(
          filter(event => event instanceof NavigationEnd)
        ).subscribe((event: any) => {
          this.showSubscriptionSection = !event.urlAfterRedirects.includes('/checkout');
          
          // 🆕 Re-detectar contexto de módulo después de cada navegación
          this.detectModuleCheckoutContext();
          
          // Cerrar menú móvil cuando se navegue
          if (this.isMobileMenuOpen) {
            this.closeMobileMenuAndOverlay();
          }
          
          // Restaurar display del megamenu después de navegación
          setTimeout(() => {
            const megamenus = document.querySelectorAll('.megamenu.style1');
            megamenus.forEach((menu: any) => {
              menu.style.display = '';
            });
          }, 100);
        })
      );

    this.subscribeToCartData(); 
    this.subscribeToWishlistData();
    this.subscribeToEcommerceConfig();
    this.checkDeviceType();

    // Escuchar el evento forceLogin para abrir el menú de cuenta automáticamente
    this.subscriptions.add(
      this.headerEventsService.forceLogin$.subscribe(() => {
        // No hace nada, jQuery controla el menú de cuenta
      })
    );
  }

  private initializeHomeData(): void {


    const listHomeSubscription = this.homeService.listCurrentHome().subscribe((resp: any) => {
      this.processBasicData(resp);
      this.processProductPrices(resp);
      this.finalizeDataProcessing();


       // Espera a que Angular renderice el DOM
      setTimeout(() => {
        cleanupHOMEINITTEMPLATE($);
        menuProductSlider($);
        sliderRefresh($); // inicializa tu carrusel
      }, 100);
    });

    this.subscriptions.add(listHomeSubscription);
  }

  private processBasicData(resp: any): void {
   
    
    // Asignar datos básicos primero
    this.ourProducts = resp.our_products
    this.hoodiesProducts = resp.hoodies_products;
    this.mugsProducts = resp.mugs_products;
    this.capsProducts = resp.caps_products;
    this.FlashProductList = resp.campaign_products;
    this.FlashSales = resp.FlashSales;
    
    // Generar slug para cada categoría sin modificar el título original
    this.categories.forEach((category: any) => {
      category.slug = this.productUIService.generateSlug(category.title); 
    });

    // Generar slug para cada Camisetas sin modificar el título original
    this.ourProducts.forEach((product: any) => {
      product.slug = this.productUIService.generateSlug(product.title); 
    });
    this.categorieOurProducts = this.categories.find(cat => cat.slug.toLowerCase() === "all-shirts");

    // Generar slug para cada Hoodies sin modificar el título original
    this.hoodiesProducts.forEach((hoodie: any) => {
      hoodie.slug = this.productUIService.generateSlug(hoodie.title); 
    });
    this.categorieHoodies = this.categories.find(cat => cat.slug.toLowerCase() === "hoodies");

    // Generar slug para cada Mugs sin modificar el título original
    this.mugsProducts.forEach((mug: any) => {
      mug.slug = this.productUIService.generateSlug(mug.title);
      mug.categorie.slug = this.productUIService.generateSlug(mug.categorie?.title || ''); 
    });
    this.categorieMugs = this.categories.find(cat => cat.slug.toLowerCase() === "mugs");

    // Generar slug para cada Caps sin modificar el título original
    this.capsProducts.forEach((cap: any) => {
      cap.slug = this.productUIService.generateSlug(cap.title);
      cap.categorie.slug = this.productUIService.generateSlug(cap.categorie?.title || '');
    });
    this.categorieCaps = this.categories.find(cat => cat.slug.toLowerCase() === "dad-hats-baseball-caps");
   }

  private processProductPrices(resp: any): void {
    // Calcular precios finales para productos normales usando el servicio
    this.ourProducts = resp.our_products.map((product: any) => {
      product.finalPrice = this.priceCalculationService.calculateFinalPrice(product, this.FlashSales);
      const priceParts = this.priceCalculationService.getPriceParts(product.finalPrice);
      product.priceInteger = priceParts.integer;
      product.priceDecimals = priceParts.decimals;
      return product;
    });

    // Calcular precios finales para productos hodies usando el servicio
    this.hoodiesProducts = resp.hoodies_products.map((hodieProduct: any) => {
      hodieProduct.finalPrice = this.priceCalculationService.calculateFinalPrice(hodieProduct, this.FlashSales);
      const priceParts = this.priceCalculationService.getPriceParts(hodieProduct.finalPrice);
      hodieProduct.priceInteger = priceParts.integer;
      hodieProduct.priceDecimals = priceParts.decimals;
      return hodieProduct;
    });

    // Calcular precios finales para productos mugs usando el servicio
    this.mugsProducts = resp.mugs_products.map((mugProduct: any) => {
      mugProduct.finalPrice = this.priceCalculationService.calculateFinalPrice(mugProduct, this.FlashSales);
      const priceParts = this.priceCalculationService.getPriceParts(mugProduct.finalPrice);
      mugProduct.priceInteger = priceParts.integer;
      mugProduct.priceDecimals = priceParts.decimals;
      return mugProduct;
    });


    // Calcular precios finales para productos de Flash Sale usando el servicio
    this.FlashProductList = this.FlashProductList.map((flashProduct: any) => {
      flashProduct.finalPrice = this.priceCalculationService.calculateFinalPrice(flashProduct, this.FlashSales);
      const priceParts = this.priceCalculationService.getPriceParts(flashProduct.finalPrice);
      flashProduct.priceInteger = priceParts.integer;
      flashProduct.priceDecimals = priceParts.decimals;
      
      return flashProduct;
    });
  }

  getPriceParts = (price: number) => {
    if (!this.priceCalculationService) {
      return { integer: '0', decimals: '00', total: '0.00' };
    }
    return this.priceCalculationService.getPriceParts(price);
  }

  private finalizeDataProcessing(): void {
    if (this.ourProducts || this.hoodiesProducts || this.mugsProducts || this.FlashProductList) {
      const processedProducts = this.productUIService.setColoresDisponibles(
        this.ourProducts, 
        [],
        this.hoodiesProducts,
        this.mugsProducts,
        this.capsProducts,
        this.FlashProductList
      );
      
      this.ourProducts = processedProducts.ourProducts;
      this.hoodiesProducts = processedProducts.hoodiesProducts;
      this.mugsProducts = processedProducts.mugsProducts;
      this.FlashProductList = processedProducts.flashProductList;
      this.capsProducts = processedProducts.capsProducts;
    }
  }

  getDiscountLabel(product: any): string | null {
    // Solo manejar campaing_discount, NO Flash Sales
    // Los Flash Sales tienen su propio componente separado
    if (product.campaing_discount && product.campaing_discount.type_discount === 1) {
      const discountPercent = product.campaing_discount.discount;
      if (discountPercent && discountPercent > 0) {
        return `−${discountPercent}%`;
      }
    }
    return null;
  }

  generateSlug(title: string): string {
    return title
      .toLowerCase() // Convertir a minúsculas
      .replace(/[^a-z0-9 -]/g, '') // Eliminar caracteres no alfanuméricos
      .replace(/\s+/g, '-') // Reemplazar los espacios por guiones
      .replace(/-+/g, '-'); // Reemplazar múltiples guiones por uno solo
  }

  isColorSelected(product: any, colorIndex: number): boolean {
    const productId = typeof product === 'string' ? product : (product.uniqueId || product.id || product._id);
    return this.selectedColors[productId] === colorIndex;
  }

  onColorSelect(product: any, colorIndex: number, newImage: string): void {
    const productId = product.uniqueId || product.id || product._id;
    
    if (!productId) {
      console.error('Product ID not found for color selection');
      return;
    }
    
    if (!newImage) {
      console.error('No image provided for color selection');
      return;
    }
    
    // Update selected color index for this specific product
    this.selectedColors[productId] = colorIndex;
    
    // Update the image tracking
    this.productImages[productId] = newImage;
    
    // Update the product's images immediately for instant feedback
    product.currentImage = newImage;
    product.imagen = newImage;
    
    // Also update the main product array for consistency
    const productIndex = this.ourProducts.findIndex((p:any) => 
      (p.uniqueId || p.id || p._id) === productId
    );
    
    if (productIndex !== -1) {
      this.ourProducts[productIndex].imagen = newImage;
      this.ourProducts[productIndex].currentImage = newImage;
      
      // Force change detection by creating a new reference
      this.ourProducts = [...this.ourProducts];
    }
    
    // Add changing animation class for visual feedback
    product.isChanging = true;
    
    // Remove animation class after short animation
    setTimeout(() => {
      product.isChanging = false;
    }, 300);
    
    // Call the parent's changeProductImage function if provided
    if (this.changeProductImage) {
      this.changeProductImage(product, newImage);
    }
    
   //✅ Color changed successfully for product ${productId} to: ${newImage}`);
  }

  changeProductImage = (product: any, imageUrl: string) => {
    this.productUIService.changeProductImage(product, imageUrl);
  }

  private checkUserAuthenticationStatus(): void {
    this.subscriptions.add(
      combineLatest([
        this.authService.user,
        this.authService.userGuest
      ]).subscribe(([user, userGuest]) => {
        const previousUser = this.currentUser;
        this.currentUser = user || userGuest; // Usa el usuario autenticado o invitado
        
        // ✅ Detectar cambios en el estado de autenticación
        if (this.currentUser) {
          
          this.processUserStatus();  // Procesar el usuario
        } else {
          
          // Limpiar carritos y wishlists cuando no hay usuario
          this.minicartRequest?.unsubscribe();
          this.minicartLoading = false;
          this.minicartLoadError = false;

          this.listCarts = [];
          this.listWishlists = [];
          this.totalCarts = 0;
          this.totalWishlist = 0;
        }
        
        // Forzar detección de cambios en UI
        this.cd.detectChanges();
      })
    );
  }

  private processUserStatus(): void {
    this.storeListCarts();
    this.storeListWishlists();
    // ⚠️ REMOVIDO: La migración guest→usuario ahora se maneja en login.component.ts
    // La sincronización aquí causaba el error: "sin un usuario autenticado"
  }

  private storeListCarts(): void {
    this.minicartRequest?.unsubscribe();

    this.minicartLoading = true;
    this.minicartLoadError = false;

    if (!this.currentUser) {
      this.minicartLoading = false;
      return;
    }

    if (!this.currentUser.email) {
      this.listCartsLocalStorage();
    } else {
      this.cartService.resetCart();
      this.listCartsDatabase();
    }
  }

  private listCartsDatabase(): void {
    this.loadMinicart(
      this.cartService.listCarts(this.currentUser._id)
    );
  }

  private listCartsLocalStorage(): void {
    this.loadMinicart(
      this.cartService.listCartsCache("Guest")
    );
  }

  private loadMinicart(request$: Observable<any>): void {
    const sessionVersion =
      this.cartService.getCartSessionVersion();

    this.minicartRequest = request$.subscribe({
      next: (resp: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        if (!Array.isArray(resp?.carts)) {
          this.handleMinicartLoadError(
            new Error("Invalid cart response")
          );
          return;
        }

        resp.carts.forEach((cart: any) => {
          this.cartService.changeCart(cart);
        });

        this.minicartLoading = false;
        this.minicartLoadError = false;
      },
      error: (error: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        this.handleMinicartLoadError(error);
      }
    });

    this.subscriptions.add(this.minicartRequest);
  }

  private handleMinicartLoadError(error: any): void {
    console.error("Error loading minicart", error);

    this.minicartLoading = false;
    this.minicartLoadError = true;
  }

  retryMinicart(): void {
    this.storeListCarts();
  }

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

  /**
   * Verifica si hay algún producto en el carrito con descuento (para usar en template)
   */
  hasAnyCartDiscount(): boolean {
    return this.listCarts.some(cart => this.hasCartItemDiscount(cart));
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
      return 0;
    }
    return this.listCarts.reduce((total: number, cart: any) => {
      const originalPrice = this.getOriginalUnitPrice(cart);
      const finalPrice = this.getFinalUnitPrice(cart);
      const discountPerItem = Math.max(0, originalPrice - finalPrice);
      return total + (discountPerItem * cart.cantidad);
    }, 0);
  }

  /**
   * Calcula el subtotal final (con descuentos aplicados)
   */
  getSubtotal(): number {
    return this.totalCarts;
  }

  /**
   * Calcula el total final (igual al subtotal ya que no hay costos de envío)
   */
  getTotal(): number {
    return this.totalCarts;
  }
  
  private subscribeToCartData(): void {
    this.subscriptions.add(
      this.cartService.currenteDataCart$.subscribe((resp: any) => {
        this.listCarts = resp;
  
        // Recalcular total usando precio final (con descuento si aplica)
        this.totalCarts = this.listCarts.reduce((sum, item) => {
          const finalPrice = this.getFinalUnitPrice(item);
          return sum + (finalPrice * item.cantidad);
        }, 0);
        this.totalCarts = parseFloat(this.totalCarts.toFixed(2));
      })
    );
  }

  /**
   * Obtiene la imagen correcta de la variedad (preview > default) o fallback al producto
   */
  getVarietyImage(cart: any): string {
    if (!cart.variedad?.files?.length) return cart.product.imagen;

    // Buscamos la imagen tipo 'preview'
    const preview = cart.variedad.files.find((f: any) => f.type === 'preview' && f.preview_url);
    if (preview) return preview.preview_url;

    // Buscamos la imagen tipo 'default'
    const def = cart.variedad.files.find((f: any) => f.type === 'default' && f.preview_url);
    if (def) return def.preview_url;

    // Fallback al producto
    return cart.product.imagen;
  }
  
  private storeListWishlists(): void {
    if (this.currentUser && !this.currentUser.email) { // Es un invitado
      this.listWishlistsLocalStorage();
    } else if (this.currentUser && this.currentUser.email) { // Autenticado
      this.listWishlistsDatabase();
    } else {
      console.warn("Error: Estado de usuario no definido");
    }
  }
  
  private listWishlistsDatabase(): void {
    if(this.currentUser && !this.currentUser.email) { //if (!this.currentUser || !this.currentUser._id) {
      console.error("Error: Intentando acceder a la base de datos sin un usuario autenticado.");
      return;
    }
  
    this.wishlistService.listWishlists(this.currentUser._id).subscribe((resp: any) => {
      resp.wishlists.forEach((wishlist: any) => this.wishlistService.changeWishlist(wishlist));
    });
  }
  
  private listWishlistsLocalStorage(): void {
    // Implementar la lógica para obtener los favoritos del local storage
  }

  navigateToProduct(slug: string, discountId?: string) {
    // 🔥 SOLUCIÓN SIMPLE: Ocultar megamenu con display:none antes de navegar
    this.closeMegamenu();
    
    // Cerrar el offcanvas del buscador
    const searchDrawer = document.getElementById('search-drawer');
    const bsOffcanvas = (window as any).bootstrap?.Offcanvas?.getInstance(searchDrawer);
    if (bsOffcanvas) {
      bsOffcanvas.hide();
    }
    
    // Limpiar campo de búsqueda
    this.search_product = '';
    this.products_search = [];
    
    // Navegación usando DynamicRouterService para mantener consistencia con country/locale
    const routeParams = ['shop', 'product', slug];
    const queryParams = discountId ? { _id: discountId } : {};
    this.dynamicRouter.navigateWithLocale(routeParams, { queryParams });
  }

  /**
   * Cierra el megamenu
   */
  closeMegamenu(): void {
    const megamenus = document.querySelectorAll('.megamenu.style1');
    megamenus.forEach((menu: any) => {
      menu.style.display = 'none';
    });
  }



  private checkDeviceType(): void {
    this.isMobile = !window.matchMedia('(min-width: 768px)').matches;
    this.isDesktop = window.matchMedia('(min-width: 992px)').matches;
    this.isTablet = !this.isMobile && !this.isDesktop;

    // Ajusta el tamaño de la imagen según el tipo de dispositivo
    if (this.isMobile) {
        this.width = 80;  // tamaño para móviles
        this.height = 80; // tamaño para móviles
    } else {
        this.width = 100; // tamaño por defecto
        this.height = 100; // tamaño por defecto
    }
  }

  private subscribeToWishlistData(): void {
    this.subscriptions.add(
      this.wishlistService.currenteDataWishlist$.subscribe((resp: any) => {
        this.listWishlists = resp;
        this.totalWishlist = this.listWishlists.reduce((sum:any, item:any) => sum + parseFloat(item.total), 0);
      })
    );
  }

  private subscribeToEcommerceConfig(): void {
    this.subscriptions.add(
      this.ecommerceGuestService.configInitial().subscribe((resp: any) => {
        this.categories = resp.categories;
      })
    );
  }

  ngAfterViewInit(): void {
    if (this.filter) {
      this.source = fromEvent(this.filter.nativeElement, "keyup");
      this.subscriptions.add(
        this.source.pipe(debounceTime(500)).subscribe(() => {
          const value = this.search_product?.trim() || '';

          if (value.length > 1) { //if (this.search_product && this.search_product.trim().length > 1) {
            const data = { search_product: this.search_product };
            this.cartService.searchProduct(data).subscribe((resp: any) => {
              this.products_search = resp.products;
            });
          } else {
            // Si el campo está vacío o tiene un solo carácter, limpiamos los resultados
            this.products_search = [];
          }
        })
      );
    }

    // Keep responsive state synchronized with CSS breakpoints
    this.subscriptions.add(
      fromEvent(window, 'resize').pipe(
        debounceTime(100)
      ).subscribe(() => {
        this.checkDeviceType();

        if (this.isDesktop && this.isMobileMenuOpen) {
          this.closeMobileMenuAndOverlay();
        }
      })
    );

    // Add escape key listener to close mobile menu
    this.subscriptions.add(
      fromEvent<KeyboardEvent>(document, 'keydown').subscribe((event) => {
        if (event.key === 'Escape' && this.isMobileMenuOpen) {
          this.closeMobileMenuAndOverlay();
        }
      })
    );
  }

  searchProduct() {
    // Verificar si hay un término de búsqueda válido
    if (this.search_product && this.search_product.trim().length > 1) {
      const data: any = { 
        search_product: this.search_product
      };
      
      // Agregar filtro de categoría si no es "Todas las categorías" (0)
      if (this.selected_category && this.selected_category !== '0') {
        data.categorie_id = this.selected_category;
      }
      
      this.cartService.searchProduct(data).subscribe((resp: any) => {
        this.products_search = resp.products;
        this.cd.detectChanges();
      });
    }
  }
  
  getRouterDiscount(product:any) {
    if (product.campaing_discount) {
      return {_id: product.campaing_discount._id};
    }
    return {};
  }

  getDiscountProduct(product:any) {
    if (product.campaing_discount) {
      if (product.campaing_discount.type_discount == 1) { // 1 es porcentaje
        return (product.price_usd*product.campaing_discount.discount*0.01).toFixed(2);
      } else { // 2 es moneda
        return product.campaing_discount.discount;
      }
    }
    return 0;
  }

  isCartItemRemoving(cart: any): boolean {
    return this.cartService.isCartItemRemoving(cart._id);
  }

  isCartItemUpdatingQuantity(cart: any): boolean {
    return this.cartService.isCartItemUpdatingQuantity(cart._id);
  }

  removeCart(cart: any): void {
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

        alertSuccess(
          this.locale === 'es'
            ? 'El producto ha sido eliminado del carrito.'
            : 'The product has been removed from your bag.'
        );
      },
      error: (error: any) => {
        if (!this.cartService.isCurrentCartSession(sessionVersion)) {
          return;
        }

        console.error('Error removing minicart item:', error);

        alertDanger(
          this.locale === 'es'
            ? 'No hemos podido eliminar el producto.'
            : 'We could not remove the product.'
        );
      }
    });
  }

  dec(cart: any) {
    if (this.isCartItemPending(cart)) return;
    if (!this.validateDecrement(cart)) return;

    this.updateCartQuantity(cart, Number(cart.cantidad) - 1);
  }

  inc(cart: any) {
    if (this.isCartItemPending(cart)) return;

    this.updateCartQuantity(cart, Number(cart.cantidad) + 1);
  }

  goLogin() {
    this.headerEventsService.emitForceLogin(); // Cuando quieras forzar login
  }
   
  isCartItemPending(cart: any): boolean {
    return this.cartService.isCartItemPending(cart._id);
  }

  private updateCartQuantity(cart: any, newQuantity: number): void {
    if (!this.currentUser) return;
    if (!Number.isSafeInteger(newQuantity) || newQuantity < 1) return;

    const cartId = cart._id;

    const sessionVersion =
      this.cartService.getCartSessionVersion();
    const finalUnitPrice = this.getFinalUnitPrice(cart);
    const total = parseFloat((finalUnitPrice * newQuantity).toFixed(2));

    const cartData = {
      _id: cartId,
      cantidad: newQuantity,
      subtotal: total,
      total: total,
      variedad: cart.variedad ? cart.variedad.id : null,
      product: cart.product._id,
    };

    if (!this.cartService.beginCartItemOperation(cartId)) return;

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
          cantidad: newQuantity,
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

        console.error('Error updating minicart quantity:', error);

        alertDanger(
          this.locale === 'es'
            ? 'No hemos podido actualizar la cantidad.'
            : 'We could not update the quantity.'
        );
      }
    });
  }

  private validateDecrement(cart: any): boolean {
    if (cart.cantidad - 1 === 0) {
      alertDanger("No puedes disminuir un producto a 0");
      return false;
    }
    return true;
  }
  
  updateTotalCarts(): void {
    // Recalcular total del minicart drawer
    this.totalCarts = this.listCarts.reduce((sum, item) => {
      const unitPrice = parseFloat(item.variedad?.retail_price ?? item.product.price_usd ?? 0);
      return sum + (unitPrice * item.cantidad);
    }, 0);
    this.totalCarts = parseFloat(this.totalCarts.toFixed(2));
  }

  isCheckoutBlocked(): boolean {
    return this.cartService.isCartSynchronizationBlocked() ||
      this.cartService.isCartOperationPending() ||
      this.cartService.hasPendingCartItems();
  }

  goToCheckout(): void {
    if (this.isCheckoutBlocked()) {
      return;
    }

    this.showSubscriptionSection = false;
    this.router.navigate(['/', this.country, this.locale, 'account', 'checkout', 'resumen'], { queryParams: { initialized: true, from: 'step2' } });
  }

  logout() {
    this.authService.logout();
    this.cartService.resetCart();
  }

  private cleanupPSWP() {
    // Limpiar los eventos asignados por pswp()
    $('.prlightbox').off('click');

    // Si PhotoSwipe está activo o existe algún lightbox abierto, ciérralo
    const pswpElement = $('.pswp')[0];

    // Hacemos un casting explícito para acceder a PhotoSwipe y PhotoSwipeUI_Default en window
    const PhotoSwipe = (window as any).PhotoSwipe;
    const PhotoSwipeUI_Default = (window as any).PhotoSwipeUI_Default;

    if (pswpElement && typeof PhotoSwipe !== 'undefined') {
      let lightBox = new PhotoSwipe(pswpElement, PhotoSwipeUI_Default, [], {});
      
      // Si el lightBox está abierto, ciérralo
      if (lightBox) {
        lightBox.close();
      }
    }
  }

  ngOnDestroy(): void {
    // 🔥 CRITICAL: Limpiar estado del menú móvil antes de destruir componente
    // Esto previene que body.menuOn persista después de navegación
    if (this.isMobileMenuOpen) {
      this.closeMobileMenuAndOverlay();
    }
    
    // 🛡️ Limpieza defensiva: asegurar que body.menuOn siempre se elimine
    document.body.classList.remove('menuOn');
    
    if (this.subscriptions) {
      this.subscriptions.unsubscribe();
    } 
    cleanupHOMEINITTEMPLATE($);
  }

  // Método para actualizar idiomas disponibles según el país (mismo patrón que preHome)
  updateAvailableLocales() {
    this.availableLocales = this.languageOptions[this.country] || [];
  }

  // Cambiar país conservando la página actual
  onCountryChange(newCountry: string): void {
    if (newCountry === this.country) {
      return;
    }

    const availableLocales = this.languageOptions[newCountry] || [];

    if (availableLocales.length === 0) {
      return;
    }

    const newLocale = availableLocales[0].code;

    this.isCountryDropdownOpen = false;

    this.dynamicRouter.changeLocale(newCountry, newLocale)
      .catch(error => {
        console.error('[Header] Error al cambiar de país:', error);
      });
  }

  // Cambiar idioma conservando la página actual
  onLocaleChange(newLocale: string): void {
    if (newLocale === this.locale) {
      return;
    }

    this.isLanguageDropdownOpen = false;

    this.dynamicRouter.changeLocale(this.country, newLocale)
      .catch(error => {
        console.error('[Header] Error al cambiar de idioma:', error);
      });
  }

  // Toggle dropdown de idioma
  toggleLanguageDropdown() {
    this.isLanguageDropdownOpen = !this.isLanguageDropdownOpen;
    if (this.isLanguageDropdownOpen) {
      this.isCountryDropdownOpen = false; // Cerrar el otro dropdown
    }
  }

  // Toggle dropdown de país
  toggleCountryDropdown() {
    this.isCountryDropdownOpen = !this.isCountryDropdownOpen;
    if (this.isCountryDropdownOpen) {
      this.isLanguageDropdownOpen = false; // Cerrar el otro dropdown
    }
  }

  // Cerrar dropdowns al hacer click fuera
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    const languageSelector = target.closest('.language-selector');
    const countrySelector = target.closest('.country-selector');
    
    if (!languageSelector) {
      this.isLanguageDropdownOpen = false;
    }
    if (!countrySelector) {
      this.isCountryDropdownOpen = false;
    }
  }

  closeMinicart(): void {
    this.minicartService.closeMinicart();
  }

  toggleMobileMenu(): void {
    // Toggle state
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
    
    console.log('Mobile menu toggled:', this.isMobileMenuOpen); // Debug log
    
    const body = document.body;
    const toggleButton = document.querySelector('.js-mobile-nav-toggle') as HTMLElement;
    const mobileNavWrapper = document.querySelector('.mobile-nav-wrapper') as HTMLElement;
    const mobileNavOverlay = document.querySelector('.mobile-nav-overlay') as HTMLElement;
    
    if (this.isMobileMenuOpen) {
      // Opening menu
      body.classList.add('menuOn');
      
      if (mobileNavWrapper) {
        mobileNavWrapper.classList.add('active');
      }
      
      if (mobileNavOverlay) {
        mobileNavOverlay.classList.add('active');
      }
      
      if (toggleButton) {
        toggleButton.classList.remove('mobile-nav--open');
        toggleButton.classList.add('mobile-nav--close');
        toggleButton.setAttribute('aria-expanded', 'true');
      }
      
      // Reset all submenus to closed state when opening menu
      const allItems = document.querySelectorAll('.mobile-nav .lvl1');
      allItems.forEach((item) => {
        item.classList.remove('expanded', 'animating');
        const submenu = item.querySelector('ul.lvl-2, ul.lvl2');
        if (submenu) {
          submenu.classList.remove('show');
        }
      });
    } else {
      // Closing menu
      body.classList.remove('menuOn');
      
      if (mobileNavWrapper) {
        mobileNavWrapper.classList.remove('active');
      }
      
      if (mobileNavOverlay) {
        mobileNavOverlay.classList.remove('active');
      }
      
      if (toggleButton) {
        toggleButton.classList.remove('mobile-nav--close');
        toggleButton.classList.add('mobile-nav--open');
        toggleButton.setAttribute('aria-expanded', 'false');
      }
    }
    
    // Trigger change detection
    this.cd.detectChanges();
  }
  
  closeMobileMenuAndOverlay(): void {
    // 🔥 CRÍTICO: Limpiar body.menuOn PRIMERO para eliminar overlay ::after inmediatamente
    document.body.classList.remove('menuOn');
    
    // Update state
    this.isMobileMenuOpen = false;
    
    console.log('Closing mobile menu'); // Debug log
    
    // Limpiar elementos del DOM (pueden no existir si *ngIf ya los eliminó)
    const toggleButton = document.querySelector('.js-mobile-nav-toggle') as HTMLElement;
    const mobileNavWrapper = document.querySelector('.mobile-nav-wrapper') as HTMLElement;
    const mobileNavOverlay = document.querySelector('.mobile-nav-overlay') as HTMLElement;
    
    if (mobileNavWrapper) {
      mobileNavWrapper.classList.remove('active');
    }
    
    if (mobileNavOverlay) {
      mobileNavOverlay.classList.remove('active');
    }
    
    if (toggleButton) {
      toggleButton.classList.remove('mobile-nav--close');
      toggleButton.classList.add('mobile-nav--open');
      toggleButton.setAttribute('aria-expanded', 'false');
    }
    
    // Trigger change detection
    this.cd.detectChanges();
  }

  toggleMobileSubmenu(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    
    const clickedLink = event.currentTarget as HTMLElement;
    const parentLi = clickedLink.closest('li') as HTMLElement;
    
    if (!parentLi) {
      console.error('❌ No parent li found');
      return;
    }
    
    // Prevent multiple rapid clicks
    if (parentLi.classList.contains('animating')) {
      return;
    }
    
    // Find the submenu
    const submenu = parentLi.querySelector('ul.lvl-2, ul.lvl2') as HTMLElement;
    
    if (!submenu) {
      console.error('❌ No submenu found');
      return;
    }
    
    // Check current state BEFORE any changes
    const hasExpandedClass = parentLi.classList.contains('expanded');
    const hasShowClass = submenu.classList.contains('show');
    const currentMaxHeight = window.getComputedStyle(submenu).maxHeight;
    
    
    
    // Mark as animating
    parentLi.classList.add('animating');
    
    // Close all other submenus at the same level
    const allSiblings = parentLi.parentElement?.querySelectorAll('li.lvl1');
    allSiblings?.forEach((sibling: Element) => {
      if (sibling !== parentLi) {
        sibling.classList.remove('expanded');
        sibling.classList.remove('animating');
        const siblingSubmenu = sibling.querySelector('ul.lvl-2, ul.lvl2');
        if (siblingSubmenu) {
          siblingSubmenu.classList.remove('show');
        }
      }
    });
    
    // Toggle current submenu
    const shouldOpen = !hasShowClass;
    
    if (shouldOpen) {
      
      parentLi.classList.add('expanded');
      submenu.classList.add('show');
      
      // Force reflow to ensure transition works
      void submenu.offsetHeight;
      
      // Verify classes were added
      // setTimeout(() => {
      //   console.log('🔍 After opening:', {
      //     hasExpanded: parentLi.classList.contains('expanded'),
      //     hasShow: submenu.classList.contains('show'),
      //     maxHeight: window.getComputedStyle(submenu).maxHeight,
      //     opacity: window.getComputedStyle(submenu).opacity
      //   });
      // }, 50);
    } else {
      parentLi.classList.remove('expanded');
      submenu.classList.remove('show');
    }
    
    // Remove animating class after transition
    setTimeout(() => {
      parentLi.classList.remove('animating');
      
    }, 400);
  }

  /**
   * 🆕 DETECTAR CONTEXTO DE MÓDULO EN CHECKOUT
   * 
   * Detecta si el checkout actual proviene de la compra de un módulo/servicio.
   * Lee el sessionStorage donde module-landing.component.ts guarda la info del módulo.
   * 
   * Esto permite que el logo del header redirija correctamente:
   * - Checkout de módulo → redirige al módulo específico
   * - Checkout normal de merch → redirige a home del ecommerce
   * 
   * @see module-landing.component.ts - purchaseModule()
   */
  private detectModuleCheckoutContext(): void {
    try {
      const modulePurchase = sessionStorage.getItem('modulePurchase');
      if (modulePurchase) {
        const moduleData = JSON.parse(modulePurchase);
        this.moduleCheckoutKey = moduleData.moduleKey || null;
      } else {
        this.moduleCheckoutKey = null;
      }
    } catch (error) {
      console.warn('Error al detectar contexto de módulo en checkout:', error);
      this.moduleCheckoutKey = null;
    }
  }

  /**
   * 🆕 OBTENER RUTA DINÁMICA DEL LOGO
   * 
   * Retorna la ruta de navegación del logo según el contexto actual:
   * - Si hay un módulo en checkout: redirige al landing del módulo (e.g., /notion-templates)
   * - Si es checkout normal de merch: redirige a la home del ecommerce (/:country/:locale/home)
   * 
   * Se usa en el template: [routerLink]="getLogoRoute()"
   * 
   * @returns Array con la ruta para routerLink
   */
  getLogoRoute(): any[] {
    if (this.moduleCheckoutKey) {
      return ['/', this.moduleCheckoutKey];
    }
    return ['/', this.country, this.locale, 'home'];
  }
}
