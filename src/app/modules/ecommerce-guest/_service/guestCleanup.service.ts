import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class GuestCleanupService {

  /**
   * Navigation must preserve the current guest identity.
   * Authentication services manage explicit session transitions.
   *
   * Retained temporarily for compatibility with existing consumers.
   */
  cleanGuestData(): void {
    // Intentionally preserve guest session and persisted records.
  }
}
