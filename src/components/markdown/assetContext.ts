import { createContext } from 'react'

/** Nạp ảnh trong kho (asset:<id>) thành Blob; null = không có trong kho. Không có provider = không nạp. */
export type AssetLoader = (id: string) => Promise<Blob | null>

export const AssetLoaderContext = createContext<AssetLoader | null>(null)
