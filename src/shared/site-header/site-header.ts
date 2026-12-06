import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { leagueAnalytics, type WeeklyRow } from '../../domain/league/league-analytics';
import { titleOdds } from '../../domain/league/title-odds';
import { startSiteMotion } from './site-motion';

interface TickerSnapshots {
  UTI_WEEKLY_TEAM_STATS?: WeeklyRow[];
  FANTASY_OWNERS?: Record<string, string>;
  UTI_PLAYER_VALUES?: [string, number][];
}

interface NavLink {
  label: string;
  href: string;
  matches?: RegExp;
}

@Component({
  selector: 'uti-site-header',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './site-header.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    style: 'display: contents',
    '(document:click)': 'closeOutside($event)',
    '(document:keydown.escape)': 'closeMenu()',
  },
})
export class SiteHeader {
  readonly siteRoot = input.required<URL>();
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly menu = viewChild.required<ElementRef<HTMLDetailsElement>>('menu');
  private readonly menuButton = viewChild.required<ElementRef<HTMLElement>>('menuButton');
  private readonly mobileMenu = viewChild.required<ElementRef<HTMLDetailsElement>>('mobileMenu');
  private readonly mobileMenuButton = viewChild.required<ElementRef<HTMLElement>>('mobileMenuButton');
  private readonly ticker = viewChild<ElementRef<HTMLElement>>('ticker');
  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  protected readonly odds = signal<ReturnType<typeof titleOdds>>([]);
  protected readonly season = signal(new Date().getFullYear());
  private readonly home: NavLink = { label: 'Home', href: 'index.html' };
  private readonly recaps: NavLink = { label: 'Recaps', href: 'recaps.html', matches: /\/(recaps\.html|2026\/week\d+\.html)$/ };
  private readonly standings: NavLink = { label: 'Standings', href: 'uti-intelligence.html', matches: /\/(uti-intelligence|history)\.html$/ };
  protected readonly nav = [this.home, this.recaps, this.standings];
  protected readonly mobileNav = [this.home, this.standings, this.recaps];
  protected readonly groups: { label: string; links: NavLink[] }[] = [
    { label: 'League', links: [
      { label: 'Record Book', href: 'record-book.html' },
      { label: 'League Contract', href: 'league-contract.html' },
    ] },
    { label: 'Tools', links: [
      { label: 'Robot Locker', href: 'robot-locker.html' },
      { label: 'Draft Night', href: 'draft-night.html' },
      { label: 'Home Run Pool', href: 'tools/home-run-pool.html' },
      { label: 'Trade Analyzer', href: 'tools/uti-trade-analyzer.html' },
      { label: 'MLB Top 100', href: 'tools/mlb-top-100.html' },
    ] },
  ];

  constructor() {
    afterNextRender(() => {
      const stopMotion = startSiteMotion(this.document);
      if (stopMotion) this.destroyRef.onDestroy(stopMotion);
      void this.loadOdds().catch(error => console.warn('League ticker could not load.', error));
    });
    const observer = new ResizeObserver(() => this.measureTicker());
    afterNextRender(() => {
      const ticker = this.ticker()?.nativeElement;
      if (ticker) observer.observe(ticker);
    });
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  protected url(path: string) {
    return new URL(path, this.siteRoot()).href;
  }

  protected current(link: NavLink) {
    const pathname = this.document.location.pathname.replace(/\/$/, '/index.html');
    return link.matches?.test(pathname) ?? new URL(this.url(link.href)).pathname === pathname;
  }

  protected inHub() {
    return this.groups.some(group => group.links.some(link => this.current(link)));
  }

  protected closeOutside(event: MouseEvent) {
    for (const { nativeElement: menu } of [this.menu(), this.mobileMenu()]) {
      if (menu.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
  }

  protected closeMenu() {
    for (const [menu, button] of [[this.menu(), this.menuButton()], [this.mobileMenu(), this.mobileMenuButton()]] as const) {
      if (!menu.nativeElement.open) continue;
      menu.nativeElement.open = false;
      button.nativeElement.focus();
    }
  }

  private async loadOdds() {
    const snapshots = this.document.defaultView as (Window & TickerSnapshots) | null;
    if (!snapshots) return;
    const missing: [boolean, string][] = [
      [!!snapshots.UTI_WEEKLY_TEAM_STATS, 'data/weekly-team-stats.js'],
      [!!snapshots.FANTASY_OWNERS, 'data/fantasy-owners.js'],
      [!!snapshots.UTI_PLAYER_VALUES, 'data/player-values.js'],
    ];
    await Promise.all(missing.filter(([loaded]) => !loaded).map(([, path]) => this.loadScript(path)));
    const rows = snapshots.UTI_WEEKLY_TEAM_STATS ?? [];
    if (!rows.length || this.destroyRef.destroyed) return;
    const now = new Date();
    const championshipPlayed = rows.some(row => /championship/i.test(row.round ?? ''));
    this.season.set(now.getFullYear() + (championshipPlayed && now.getMonth() >= 8 ? 1 : 0));
    this.odds.set(titleOdds(snapshots.FANTASY_OWNERS ?? {}, leagueAnalytics.buildSummary(rows).powerRankings, snapshots.UTI_PLAYER_VALUES ?? []));
  }

  private loadScript(path: string) {
    return new Promise<void>((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = this.url(path);
      script.onload = () => resolve();
      script.onerror = () => reject(Error(`Could not load ${path}`));
      this.document.head.append(script);
    });
  }

  private measureTicker() {
    const ticker = this.ticker()?.nativeElement;
    const track = this.track()?.nativeElement;
    if (!ticker || !track || ticker.hidden) return;
    this.document.documentElement.style.setProperty('--sticky-top', `${ticker.offsetHeight}px`);
    const width = track.firstElementChild?.getBoundingClientRect().width ?? 0;
    track.style.setProperty('--ticker-duration', `${Math.max(20, width / 40)}s`);
  }
}
