declare module '@pagefind/default-ui' {
  export interface PagefindUiOptions {
    element?: string | HTMLElement
    baseUrl?: string
    bundlePath?: string
    [key: string]: unknown
  }

  export class PagefindUI {
    constructor(options: PagefindUiOptions)
    triggerFilters(filters: Record<string, string[]>): void
    triggerSearch(term: string): void
    destroy(): void
  }
}
