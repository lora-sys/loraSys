export interface SearchUiHandle {
  triggerFilters(filters: Record<string, string[]>): void
  triggerSearch(query: string): void
  destroy(): void
}

export interface SearchUiConstructor<Options> {
  new (options: Options): SearchUiHandle
}

export interface SearchIndexModule {
  options(config: { baseUrl: string }): Promise<void> | void
  filters(): Promise<unknown>
}

export interface MountSiteSearchInput<Options> {
  PagefindUI: SearchUiConstructor<Options>
  options: Options
  baseUrl: string
  loadIndex: () => Promise<SearchIndexModule>
}

export interface MountSiteSearchResult {
  ui: SearchUiHandle
  ready: Promise<unknown>
}

/**
 * Constructs Pagefind UI synchronously so the search input exists on first paint,
 * then resolves index readiness separately for error reporting and filters.
 */
export function mountSiteSearch<Options>({
  PagefindUI,
  options,
  baseUrl,
  loadIndex
}: MountSiteSearchInput<Options>): MountSiteSearchResult {
  const ui = new PagefindUI(options)
  const ready = loadIndex().then(async (index) => {
    await index.options({ baseUrl })
    return index.filters()
  })
  return { ui, ready }
}
