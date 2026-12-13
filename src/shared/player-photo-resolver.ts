import { Injectable, signal } from '@angular/core';
import { findLicensedPlayerPhotos, type LicensedPlayerPhoto } from './licensed-player-photos';

@Injectable({ providedIn: 'root' })
export class PlayerPhotoResolver {
  private readonly resolved = signal(new Map<number, LicensedPlayerPhoto>());
  private readonly pending = new Set<number>();
  private readonly checked = new Set<number>();
  private readonly retryAfter = new Map<number, number>();
  private running = false;

  photo(id?: number) {
    return id ? this.resolved().get(id) : undefined;
  }

  request(ids: readonly number[]) {
    for (const id of ids) {
      if (id > 0 && !this.checked.has(id) && (this.retryAfter.get(id) ?? 0) <= Date.now()) this.pending.add(id);
    }
    if (!this.running && this.pending.size) void this.resolve();
  }

  private async resolve() {
    this.running = true;
    while (this.pending.size) {
      const batch = [...this.pending].slice(0, 24);
      for (const id of batch) {
        this.pending.delete(id);
        this.checked.add(id);
      }
      try {
        const photos = await findLicensedPlayerPhotos(batch, markup =>
          new DOMParser().parseFromString(markup, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? '');
        this.resolved.update(existing => new Map([...existing, ...photos]));
      } catch {
        for (const id of batch) {
          this.checked.delete(id);
          this.retryAfter.set(id, Date.now() + 60_000);
        }
      }
    }
    this.running = false;
  }
}

