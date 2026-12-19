import { ChangeDetectionStrategy, Component, ElementRef, inject, computed, input, output, signal } from '@angular/core';
import type { Player } from './trade-analyzer-data';
import { normalizeName } from './trade-analyzer-model';
import { alternatives, type DropGroup } from './roster-impact';

@Component({
  selector: 'uti-drop-replacement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="drop-row">
      <div>{{ player().name }} <small>{{ position(player()) }}</small></div>
      <b>{{ player().dynastyValue }}</b>
      <button type="button" class="trigger" [attr.aria-expanded]="open()"
        [attr.aria-label]="'Replace '+player().name" (click)="toggle()">Replace ▾</button>
    </div>
    @if (open()) {
      <div class="picker">
        <input type="search" placeholder="Search replacements" autocomplete="off"
          [attr.aria-label]="'Search replacements for '+player().name"
          (input)="query.set($any($event.target).value)"
          (keydown.enter)="matches().length && select(matches()[0])">
        <div class="choices">
          @for (p of matches(); track p.assetId) {
            <button type="button" (click)="select(p)">
              <span>{{ p.name }} <small>{{ position(p) }}</small></span><b>{{ p.dynastyValue }}</b>
            </button>
          } @empty { <small>No matching replacements</small> }
        </div>
      </div>
    }
  `,
  host: {'(keydown.escape)':'close(true)', '(focusout)':'onExit($event)'},
  styles: [`
    :host { display:block; position:relative; font-size:.89rem; }
    .drop-row, .choices button { display:flex; align-items:center; gap:10px; padding:6px 0; }
    b { margin-left:auto; color:var(--accent); }
    small { color:var(--color-text-muted); }
    input,button { background:#071425; border:1px solid var(--color-border); color:inherit; font:inherit; border-radius:8px; padding:8px; }
    button { cursor:pointer; min-height:38px; }
    .picker { position:absolute; z-index:8; inset:100% 0 auto; padding:8px; background:var(--color-surface-solid,#111f34); border:1px solid var(--color-border); border-radius:10px; box-shadow:0 10px 22px #0006; }
    input { width:100%; font-size:1rem; }
    .choices { max-height:190px; overflow:auto; margin-top:5px; }
    .choices button { width:100%; padding:10px; text-align:left; background:transparent; border:none; }
    button:hover { background:#ffffff14; }
    :focus-visible { outline:2px solid var(--accent); }
    @media(max-width:740px) { .picker { position:static; } .drop-row { gap:6px; } }
  `],
})
export class DropReplacement {
  readonly player = input.required<Player>();
  readonly group = input.required<DropGroup>();
  readonly replacement = output<string>();
  readonly open = signal(false);
  readonly query = signal('');
  readonly matches = computed(()=>{
    const term=normalizeName(this.query());
    return alternatives(this.group()).filter(p=>normalizeName(p.name+' '+this.position(p)).includes(term));
  });

  position(p:Player) { return p.rosterPosition || p.positions?.join('/') || p.role; }

  toggle() {
    if (this.open()) return this.close(false);
    this.query.set('');
    this.open.set(true);
    setTimeout(()=>this.host.nativeElement.querySelector('input')?.focus());
  }

  close(restore:boolean) {
    if (restore) this.host.nativeElement.querySelector<HTMLButtonElement>('.trigger')?.focus();
    this.open.set(false);
  }

  onExit(event:FocusEvent) {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node|null)) this.close(false);
  }

  select(player:Player) {
    this.close(false);
    this.replacement.emit(player.assetId!);
  }
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
}
