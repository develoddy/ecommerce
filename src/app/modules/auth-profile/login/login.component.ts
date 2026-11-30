import { Component, OnInit, OnDestroy } from '@angular/core';
import { AuthService } from '../_services/auth.service';
import { ActivatedRoute, Router, NavigationEnd } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { CartService } from '../../ecommerce-guest/_service/cart.service';
import { LocalizationService } from 'src/app/services/localization.service';
import { Subscription } from 'rxjs';
import { SeoService } from 'src/app/services/seo.service';

declare function alertDanger([]):any;
declare function alertWarning([]):any;
declare function alertSuccess([]):any;

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit, OnDestroy {

  email:string = "";
  password:string = "";

  isMobile: boolean = false;
  isTablet: boolean = false;
  isDesktop: boolean = false;

  isPasswordVisible: boolean = false;

  errorAutenticate:boolean=false;
  errorMessageAutenticate:string="";
  CURRENT_USER_AUTHENTICATED:any=null;

  public loading: boolean = false;

  private subscriptions: Subscription = new Subscription();

  locale: string = "";
  country: string = "";  
  
  constructor(
    public _authService: AuthService,
    public cartService: CartService,
    public _router: Router,
    public translate: TranslateService,
    public routerActived: ActivatedRoute,
    private localizationService: LocalizationService,
    private seoService: SeoService
  ) {
    this.country = this.localizationService.country;
    this.locale = this.localizationService.locale;
  }

  ngOnInit(): void {
    this.setupSEO();

    this.subscriptions.add(
      this._router.events.subscribe(event => {
        if (event instanceof NavigationEnd) {
          this.country = this.localizationService.country;
          this.locale = this.localizationService.locale;
          this.setupSEO();
        }
      })
    );

    this._authService.loading$.subscribe(isLoading => {
      this.loading = isLoading;
    });

    this.verifyAuthenticatedUser();

    if (this.CURRENT_USER_AUTHENTICATED) {
      this._router.navigate([
        '/', this.country, this.locale, 'home'
      ]);
    } // VERIFICA EL USUARIO AUTENTICADO
    this.checkDeviceType();
  }

  private verifyAuthenticatedUser(): void {
    this._authService.user.subscribe( user => {
      if ( user ) {
        this.CURRENT_USER_AUTHENTICATED = user;
      } else {
        this.CURRENT_USER_AUTHENTICATED = null;
      }
    });
  }

  private checkDeviceType(): void {
    const width = window.innerWidth;
    this.isMobile = width <= 480;
    this.isTablet = width > 480 && width <= 768;
    this.isDesktop = width > 768;
  }

  togglePasswordVisibility(): void {
    this.isPasswordVisible = !this.isPasswordVisible;
  }

  /**
   * 🧹 Limpiar campo de email
   */
  clearEmail(): void {
    this.email = "";
    this.errorAutenticate = false;
    // Enfocar el campo después de limpiar
    setTimeout(() => {
      const emailInput = document.getElementById('CustomerEmail');
      if (emailInput) {
        emailInput.focus();
      }
    }, 100);
  }

  /**
   * 🧹 Limpiar campo de contraseña
   */
  clearPassword(): void {
    this.password = "";
    this.errorAutenticate = false;
    this.isPasswordVisible = false; // Ocultar contraseña al limpiar
    // Enfocar el campo después de limpiar
    setTimeout(() => {
      const passwordInput = document.getElementById('CustomerPassword');
      if (passwordInput) {
        passwordInput.focus();
      }
    }, 100);
  }

  /**
   * Migra el carrito del guest al usuario autenticado
   */
  private migrateGuestCart(user: any): void {
    this.cartService.syncCartWithBackend([], user._id).subscribe({
      next: (response: any) => {
        this.cartService.resetCart();

        (response.carts || []).forEach((cart: any) => {
          this.cartService.changeCart(cart);
        });

        // Clear local guest identity only after successful migration.
        this._authService.removeUserGuestLocalStorage();

        this._router.navigate([
          '/', this.country, this.locale, 'home'
        ]);
      },
      error: () => {
        // Preserve guest identity and persisted cart on failure.
        console.error('[CartMigration] Migration failed');

        alertDanger(
          this.localizationService.getTranslationLocale() === 'es'
            ? 'No se ha podido sincronizar el carrito.'
            : 'Your shopping cart could not be synchronized.'
        );
      }
    });
  }

  public login() {
    if (!this.email) {
      alertDanger("Es necesario ingresar el email");
      return;
    }

    if (!this.password) {
      alertDanger("Es necesario ingresar el password");
      return;
    }

    const subscriptionLogin = this._authService.login(this.email, this.password).subscribe((
      resp:any) => {
        if ( !resp.error && resp && resp.USER_FRONTED ) {
          // ✅ MIGRACIÓN DE CARRITO GUEST → USUARIO AUTENTICADO
          const guestData = localStorage.getItem('user_guest');
          if (guestData) {
            console.log('🔄 Detectado guest con carrito, iniciando migración...');
            this.migrateGuestCart(resp.USER_FRONTED.user);
          } else {
            // No hay guest, limpiar cualquier dato residual y navegar
            console.log('ℹ️ Login sin guest, navegando...');
            this._authService.removeUserGuestLocalStorage();
            this._router.navigate(['/', this.country, this.locale, 'home']);
          }
        } else {
          this.errorAutenticate = true;
          this.errorMessageAutenticate = resp.error?.message || 'Error de autenticación';
        }
      });
    this.subscriptions.add(subscriptionLogin);
  }

  private setupSEO(): void {
    const isSpanish = this.localizationService.getTranslationLocale() === 'es';

    this.seoService.updateUtilitySeo(
      isSpanish ? 'Iniciar sesión' : 'Sign in',
      isSpanish
        ? 'Accede a tu cuenta de LujanDev.'
        : 'Sign in to your LujanDev account.'
    );
  }

  changeLanguageToSpanish(): void {
    this.translate.use('es');
  }
  
  changeLanguageToEnglish(): void {
    this.translate.use('en');
  }

  ngOnDestroy(): void {
    this.seoService.restoreIndexing();
    if (this.subscriptions) {
      this.subscriptions.unsubscribe();
    }
  }
}
