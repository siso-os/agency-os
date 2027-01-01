// origin: siso build. The pages of Products that are not one product: each has a way back to the list.
export const PAGE_NAMES = ['split', 'runs', 'approve', 'batches', 'review', 'sets', 'prices', 'others', 'search', 'many', 'file', 'places', 'scan', 'codes', 'same', 'left', 'tags', 'way', 'online', 'stalls', 'family', 'logos'] as const
export type PageName = (typeof PAGE_NAMES)[number]
export const isPage = (name: string | undefined): name is PageName => (PAGE_NAMES as readonly (string | undefined)[]).includes(name)
